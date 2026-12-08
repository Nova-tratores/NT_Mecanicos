'use client'
// Pausa do dia (José, 08/12/2026): o técnico aponta quando saiu para almoçar e quando voltou, ou marca que não
// parou. As horas do dia descontam a pausa (lib/diasRelatorio.ts → pausaDoDia/minutosTrabalhados).
// Usado no "Salvar horários" da OS e no relatório (preencher).
import { Coffee } from 'lucide-react'
import { colors } from '@/lib/ui'
import { pausaDoDia, horasTexto, minutosTrabalhados, type PausaDia } from '@/lib/diasRelatorio'
import CampoHora from './CampoHora'

export default function PausaDoDia({ inicio, fim, valor, onChange, inputStyle, labelStyle, className, obrigatorio }: {
  inicio: string
  fim: string
  valor: PausaDia
  onChange: (p: PausaDia) => void
  inputStyle: React.CSSProperties
  labelStyle: React.CSSProperties
  className?: string
  /** no relatório a resposta é obrigatória: destaca enquanto não respondeu */
  obrigatorio?: boolean
}) {
  const r = pausaDoDia(inicio, fim, valor)
  const falta = obrigatorio && !r.respondida
  const trabalhadas = inicio && fim && r.respondida && !r.erro ? horasTexto(minutosTrabalhados(inicio, fim, valor)) : ''

  return (
    <div style={{
      border: `1px solid ${r.erro ? colors.danger : falta ? colors.warningBorder : colors.border}`,
      background: falta ? colors.warningBg : '#fff', borderRadius: 12, padding: '10px 12px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14.5, fontWeight: 500, color: colors.text, marginBottom: 8 }}>
        <Coffee size={16} color={colors.textSubtle} /> Pausa para almoço{obrigatorio && <span style={{ color: colors.danger }}> *</span>}
      </div>
      {!valor.semPausa && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <label style={labelStyle}>Saiu para almoçar</label>
            <CampoHora value={valor.pausaInicio || ''} className={className} style={inputStyle} rotulo="Saiu para almoçar"
              onChange={(v) => onChange({ ...valor, pausaInicio: v, semPausa: false })} />
          </div>
          <div style={{ minWidth: 0 }}>
            <label style={labelStyle}>Voltou</label>
            <CampoHora value={valor.pausaFim || ''} className={className} style={inputStyle} rotulo="Voltou"
              onChange={(v) => onChange({ ...valor, pausaFim: v, semPausa: false })} />
          </div>
        </div>
      )}
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: valor.semPausa ? 0 : 8, minHeight: 36, cursor: 'pointer', fontSize: 14.5, color: colors.text }}>
        <input type="checkbox" checked={!!valor.semPausa} style={{ width: 20, height: 20 }}
          onChange={(e) => onChange(e.target.checked ? { semPausa: true } : {})} />
        Não parei neste dia
      </label>
      {r.erro && <div style={{ fontSize: 13.5, color: colors.danger, marginTop: 4, lineHeight: 1.4 }}>{r.erro}</div>}
      {trabalhadas && (
        <div style={{ fontSize: 13.5, color: colors.textMuted, marginTop: 4 }}>
          Trabalhado no dia: <b style={{ fontWeight: 500, color: colors.text }}>{trabalhadas}</b>{r.min > 0 ? ` (descontou ${horasTexto(r.min)} de almoço)` : ''}
        </div>
      )}
      {trabalhadas && r.fora && (
        <div style={{ fontSize: 13.5, color: colors.textMuted, marginTop: 2 }}>
          {r.min > 0 ? 'Parte do almoço foi fora do horário do serviço: essa parte não desconta.' : 'Almoço fora do horário do serviço: não desconta nada.'}
        </div>
      )}
    </div>
  )
}
