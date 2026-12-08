// VERSÕES DO RELATÓRIO (José, 08/12/2026) — regras puras, sem banco. Usadas pela tela da OS, pelo formulário e
// pelo servidor (/api/relatorio/versao). O Portal tem a mesma regra em lib/pos/versoes-relatorio.ts.
//  - v1 = o relatório original; o técnico pode mandar mais 2 (v2, v3). Total 3.
//  - Uma versão esperando aprovação por vez.
//  - Só até a OS ser faturada (depois disso o relatório não muda mais).
//  - Quem aprova é o responsável do setor Pós Vendas (no Portal).
import { normFase } from './fasesRelatorio'

export const LIMITE_VERSOES = 3

export type SituacaoVersao = 'original' | 'pendente' | 'aprovada' | 'reprovada'

export interface VersaoRelatorio {
  id: number
  ordem_servico: string
  versao: number
  situacao: SituacaoVersao
  pdf_url: string | null
  o_que_mudou: string | null
  tecnico_nome: string | null
  enviado_em: string
  decidido_por_nome: string | null
  decidido_em: string | null
  motivo_reprovacao: string | null
}

/** fases em que a OS já foi faturada (ou cancelada): não aceita mais versão nova */
const FASES_FATURADA = new Set(['Enviado Para Omie', 'Cobrando Cliente', 'Concluída', 'Cancelada'].map(normFase))
export const osJaFaturada = (status: unknown) => FASES_FATURADA.has(normFase(String(status ?? '')))

/** a versão que vale hoje: a última aprovada; sem nenhuma aprovada, a original (v1). */
export function versaoPrincipal(versoes: Pick<VersaoRelatorio, 'versao' | 'situacao'>[]): number {
  const aprovadas = versoes.filter((v) => v.situacao === 'aprovada').map((v) => v.versao)
  return aprovadas.length ? Math.max(...aprovadas) : 1
}

/** pode mandar uma versão nova agora? Sem lista de versões = só existe a original (v1). */
export function podeMandarNovaVersao(
  versoes: Pick<VersaoRelatorio, 'versao' | 'situacao'>[],
  statusOS: unknown,
): { pode: boolean; proxima: number; motivo: string } {
  const usadas = versoes.length ? Math.max(...versoes.map((v) => v.versao)) : 1
  const proxima = usadas + 1
  if (osJaFaturada(statusOS)) return { pode: false, proxima, motivo: 'A OS já foi faturada: o relatório não muda mais.' }
  if (versoes.some((v) => v.situacao === 'pendente')) return { pode: false, proxima, motivo: 'Já tem uma versão esperando aprovação do Pós-Vendas.' }
  if (usadas >= LIMITE_VERSOES) return { pode: false, proxima, motivo: `Esta OS já tem ${LIMITE_VERSOES} versões (o limite).` }
  return { pode: true, proxima, motivo: '' }
}

/** texto curto da situação, igual no app e no Portal */
export function rotuloVersao(v: Pick<VersaoRelatorio, 'versao' | 'situacao'>, principal: number): string {
  if (v.versao === principal) return `v${v.versao} · principal`
  if (v.situacao === 'pendente') return `v${v.versao} · aguardando aprovação`
  if (v.situacao === 'reprovada') return `v${v.versao} · reprovada`
  return `v${v.versao} · substituída`
}
