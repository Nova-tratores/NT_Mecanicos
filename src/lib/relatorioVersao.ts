// NOVA VERSÃO DO RELATÓRIO (José, 08/12/2026). O técnico corrige um relatório já enviado: a correção NÃO
// sobrescreve o relatório da OS. Vira uma versão "pendente" em os_relatorio_versoes, e o Pós-Vendas é avisado
// (sino do Portal, só a líder). Quem aprova é o responsável do setor Pós Vendas, no Portal. Regras em lib/versoesRelatorio.ts.
import { supabaseAdmin } from '@/lib/apiAuth'
import { COLUNAS, tecnicoDaOS, resolverFotos } from '@/lib/relatorioRecebido'
import { podeMandarNovaVersao, type VersaoRelatorio } from '@/lib/versoesRelatorio'

type Rec = Record<string, unknown>
const TV = 'os_relatorio_versoes'

/** "DD/MM/AAAA" ou "AAAA-MM-DD" (coluna Data do relatório) → ISO ao meio-dia; sem data = agora */
function dataDoRelatorio(v: unknown): string {
  const s = String(v ?? '').trim()
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s)
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  const [a, m, d] = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : []
  return a ? new Date(`${a}-${m}-${d}T12:00:00-03:00`).toISOString() : new Date().toISOString()
}

/** guarda o relatório atual como v1 (original), na primeira correção da OS. */
async function garantirOriginal(os: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const sb = supabaseAdmin()
  const { data: tem } = await sb.from(TV).select('id').eq('ordem_servico', os).eq('versao', 1).limit(1)
  if (tem?.length) return { ok: true }
  const { data: linhas, error } = await sb.from('Ordem_Servico_Tecnicos').select('*').eq('Ordem_Servico', os).eq('Status', 'enviado')
    .order('IdOs', { ascending: false }).limit(1)
  if (error) return { ok: false, erro: error.message }
  const atual = (linhas?.[0] || null) as Rec | null
  if (!atual) return { ok: false, erro: 'Esta OS ainda não tem relatório enviado. Envie o relatório normal primeiro.' }
  const { data: o } = await sb.from('Ordem_Servico').select('ID_Relatorio_Final').eq('Id_Ordem', os).maybeSingle()
  const dados: Rec = {}
  for (const [k, v] of Object.entries(atual)) if (COLUNAS.has(k)) dados[k] = v
  const { error: eIns } = await sb.from(TV).insert({
    ordem_servico: os, versao: 1, situacao: 'original', dados,
    pdf_url: ((o as Rec | null)?.ID_Relatorio_Final as string) || null,
    tecnico_nome: (atual.TecResp1 as string) || null,
    enviado_em: dataDoRelatorio(atual.Data),
  })
  // 23505 = outro envio gravou a v1 ao mesmo tempo: tudo bem
  if (eIns && eIns.code !== '23505') return { ok: false, erro: eIns.message }
  return { ok: true }
}

/** avisa no sino do Portal SÓ a líder do Pós-Vendas (responsável do setor na tabela setores) — José, 08/12/2026 */
export async function avisarPosVendas(os: string, versao: number, tecnico: string, oQueMudou: string) {
  try {
    const sb = supabaseAdmin()
    const { data } = await sb.from('setores').select('responsavel_id').eq('chave', 'Pós Vendas').maybeSingle()
    const lider = (data as { responsavel_id?: string | null } | null)?.responsavel_id
    if (!lider) { console.warn('[versao] setor Pós Vendas sem responsável: ninguém foi avisado', os); return }
    await sb.from('portal_notificacoes').insert({
      user_id: lider, tipo: 'os_tecnico',
      titulo: `Relatório v${versao} da ${os} para aprovar`,
      descricao: `${tecnico} mandou uma nova versão do relatório.${oQueMudou ? ` O que mudou: ${oQueMudou.slice(0, 180)}` : ''}`,
      link: `/pos?id=${encodeURIComponent(os)}`,
    })
  } catch (e) { console.warn('[versao] aviso ao Pós-Vendas falhou:', os, e instanceof Error ? e.message : e) }
}

export type ResultadoVersao = { ok: true; id: number; versao: number } | { ok: false; erro: string }

export async function receberNovaVersao(args: {
  os: string; payload: Rec; oQueMudou: string; tecnicoNome: string; nomes: string[]; isAdmin: boolean; userId: string
  /** false só no teste: não dispara o aviso (o aviso no sino também manda push no celular) */
  avisar?: boolean
}): Promise<ResultadoVersao> {
  const sb = supabaseAdmin()
  const { data: osRow } = await sb.from('Ordem_Servico').select('Status, Os_Tecnico, Os_Tecnico2').eq('Id_Ordem', args.os).maybeSingle()
  if (!osRow) return { ok: false, erro: `OS ${args.os} não existe` }
  if (!args.isAdmin && !tecnicoDaOS(osRow as Rec, args.nomes)) return { ok: false, erro: 'A OS não está no seu nome.' }
  if (!args.oQueMudou.trim()) return { ok: false, erro: 'Escreva o que você corrigiu.' }

  const orig = await garantirOriginal(args.os)
  if (!orig.ok) return orig

  const { data: lista, error: eLista } = await sb.from(TV).select('versao, situacao').eq('ordem_servico', args.os)
  if (eLista) return { ok: false, erro: eLista.message }
  const regra = podeMandarNovaVersao((lista || []) as Pick<VersaoRelatorio, 'versao' | 'situacao'>[], (osRow as Rec).Status)
  if (!regra.pode) return { ok: false, erro: regra.motivo }

  const limpo: Rec = {}
  for (const [k, v] of Object.entries(args.payload)) if (COLUNAS.has(k)) limpo[k] = v
  limpo.Ordem_Servico = args.os
  limpo.Status = 'enviado'
  delete limpo.pdf_criado
  let dados: Rec
  try { dados = await resolverFotos(limpo, args.os) } catch (e) { return { ok: false, erro: (e as Error).message } }

  const { data: nova, error } = await sb.from(TV).insert({
    ordem_servico: args.os, versao: regra.proxima, situacao: 'pendente', dados,
    o_que_mudou: args.oQueMudou.trim().slice(0, 1000), tecnico_nome: args.tecnicoNome, user_id: args.userId,
  }).select('id').maybeSingle()
  if (error) return { ok: false, erro: error.code === '23505' ? 'Já tem uma versão esperando aprovação.' : error.message }

  if (args.avisar !== false) await avisarPosVendas(args.os, regra.proxima, args.tecnicoNome, args.oQueMudou)
  return { ok: true, id: Number((nova as Rec | null)?.id), versao: regra.proxima }
}

/** o celular gerou o PDF da versão e subiu no storage: grava o link (só na versão dele que ainda está pendente) */
export async function anexarPdfVersao(args: { id: number; pdfUrl: string; userId: string; isAdmin: boolean }): Promise<{ ok: boolean; erro?: string }> {
  if (!/^https:\/\//.test(args.pdfUrl)) return { ok: false, erro: 'link do PDF inválido' }
  const sb = supabaseAdmin()
  let q = sb.from(TV).update({ pdf_url: args.pdfUrl }).eq('id', args.id).eq('situacao', 'pendente')
  if (!args.isAdmin) q = q.eq('user_id', args.userId)
  const { data, error } = await q.select('id')
  if (error) return { ok: false, erro: error.message }
  if (!data?.length) return { ok: false, erro: 'versão não encontrada (ou já decidida)' }
  return { ok: true }
}
