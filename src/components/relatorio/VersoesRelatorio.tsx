'use client'
// VERSÕES DO RELATÓRIO na tela da OS (José, 08/12/2026). Substitui o "Editar OS enviada (48 h)": o técnico vê
// todas as versões da OS (principal, aguardando, reprovada), abre o PDF de cada uma e manda uma nova (até 3,
// contando o original), enquanto a OS não foi faturada. Quem aprova é o Pós-Vendas, no Portal.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardEdit, CheckCircle, Clock, XCircle, FileText, History } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { offlineGet, offlineSet } from '@/lib/offlineCache'
import { colors } from '@/lib/ui'
import { LIMITE_VERSOES, podeMandarNovaVersao, versaoPrincipal, type VersaoRelatorio } from '@/lib/versoesRelatorio'
import { gerarPdfDaVersao } from '@/lib/gerarEAnexarRelatorio'

const dataBR = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Sao_Paulo' })
}

export default function VersoesRelatorio({ osId, statusOS, pdfAtual, exemplo }: {
  osId: string; statusOS: string; pdfAtual?: string | null
  /** só para página de prévia local: usa esta lista e não busca no banco */
  exemplo?: VersaoRelatorio[]
}) {
  const [versoes, setVersoes] = useState<VersaoRelatorio[] | null>(exemplo ?? null)
  const [gerando, setGerando] = useState<number | null>(null)

  // versão pendente que ficou sem PDF (o envio do arquivo falhou): gera de novo com os dados gravados
  const gerarPdf = async (v: Partial<VersaoRelatorio>) => {
    if (!v.id || gerando) return
    setGerando(v.id)
    const r = await gerarPdfDaVersao(v.id)
    setGerando(null)
    if (!r.ok) { alert('O PDF não foi gerado: ' + r.erro); return }
    setVersoes((l) => (l || []).map((x) => (x.id === v.id ? { ...x, pdf_url: r.pdfUrl } : x)))
  }

  useEffect(() => {
    if (exemplo) return
    let vivo = true
    const chave = `versoes-relatorio:${osId}`
    offlineGet<VersaoRelatorio[]>(chave).then((c) => { if (vivo && c) setVersoes((v) => v ?? c) }).catch(() => {})
    supabase.from('os_relatorio_versoes')
      .select('id, ordem_servico, versao, situacao, pdf_url, o_que_mudou, tecnico_nome, enviado_em, decidido_por_nome, decidido_em, motivo_reprovacao')
      .eq('ordem_servico', osId).order('versao')
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) { setVersoes((v) => v ?? []); return }
        const lista = (data || []) as VersaoRelatorio[]
        setVersoes(lista)
        void offlineSet(chave, lista).catch(() => {})
      })
    return () => { vivo = false }
  }, [osId, exemplo])

  const lista = versoes || []
  const principal = versaoPrincipal(lista)
  const regra = podeMandarNovaVersao(lista, statusOS)
  // sem nenhuma correção ainda: só existe a v1 (o envio original), que não está na tabela
  const linhas: (Pick<VersaoRelatorio, 'versao' | 'situacao'> & Partial<VersaoRelatorio>)[] = lista.length ? lista : [{ versao: 1, situacao: 'original', pdf_url: pdfAtual || null }]

  return (
    <div style={{ background: colors.surface, borderRadius: 16, padding: 16, border: `1px solid ${colors.border}`, boxShadow: '0 10px 24px -20px rgba(15,23,42,.5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 500, color: colors.text, marginBottom: 10 }}>
        <History size={18} color={colors.primary} /> Versões do relatório
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {linhas.map((v) => {
          const ehPrincipal = v.versao === principal
          const cor = ehPrincipal ? colors.success : v.situacao === 'pendente' ? colors.warning : v.situacao === 'reprovada' ? colors.danger : colors.textSubtle
          const Icone = ehPrincipal ? CheckCircle : v.situacao === 'pendente' ? Clock : v.situacao === 'reprovada' ? XCircle : History
          const texto = ehPrincipal ? 'Principal' : v.situacao === 'pendente' ? 'Aguardando aprovação' : v.situacao === 'reprovada' ? 'Reprovada' : 'Substituída'
          return (
            <div key={v.versao} style={{ border: `1px solid ${colors.border}`, borderLeft: `4px solid ${cor}`, borderRadius: 12, padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <b style={{ fontSize: 15, fontWeight: 500, color: colors.text }}>v{v.versao}</b>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, color: cor }}><Icone size={14} /> {texto}</span>
                <span style={{ fontSize: 13, color: colors.textSubtle, marginLeft: 'auto' }}>{dataBR(v.enviado_em || null)}</span>
              </div>
              {v.o_que_mudou && <div style={{ fontSize: 13.5, color: colors.textMuted, marginTop: 4, lineHeight: 1.4 }}>O que mudou: {v.o_que_mudou}</div>}
              {v.situacao === 'reprovada' && v.motivo_reprovacao && (
                <div style={{ fontSize: 13.5, color: '#991B1B', marginTop: 4, lineHeight: 1.4 }}>Motivo: {v.motivo_reprovacao}{v.decidido_por_nome ? ` (${v.decidido_por_nome.split(' ')[0]})` : ''}</div>
              )}
              {v.pdf_url && (
                <a href={v.pdf_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 13.5, color: colors.primary, textDecoration: 'none' }}>
                  <FileText size={14} /> Abrir PDF
                </a>
              )}
              {!v.pdf_url && v.situacao === 'pendente' && v.id && !exemplo && (
                <button type="button" onClick={() => gerarPdf(v)} disabled={gerando !== null} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, padding: '6px 10px', borderRadius: 8,
                  fontSize: 13.5, color: colors.primary, background: 'transparent', border: `1px solid ${colors.border}`, cursor: 'pointer',
                }}>
                  <FileText size={14} /> {gerando === v.id ? 'Gerando PDF...' : 'PDF não subiu · Gerar PDF'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {versoes === null ? null : regra.pode ? (
        <Link href={`/os/${osId}/preencher`} className="hb" style={{
          display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, padding: '12px 14px', borderRadius: 12,
          textDecoration: 'none', color: colors.text, border: `1px solid ${colors.warningBorder}`, background: colors.warningBg,
        }}>
          <ClipboardEdit size={22} color={colors.warning} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 500 }}>Mandar versão v{regra.proxima}</div>
            <div style={{ fontSize: 13, color: colors.textMuted }}>Corrigir o relatório · vai para o Pós-Vendas aprovar · {regra.proxima} de {LIMITE_VERSOES}</div>
          </div>
        </Link>
      ) : (
        <div style={{ marginTop: 12, fontSize: 13.5, color: colors.textSubtle, lineHeight: 1.4 }}>{regra.motivo}</div>
      )}
    </div>
  )
}
