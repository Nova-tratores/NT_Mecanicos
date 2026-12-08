'use client'
// Campo de hora do app (José, 08/12/2026): troca o <input type="time">. O relógio do Android abria com o
// botão "DEFINIR" quase escondido (cortado em tela pequena / letra grande) e não dá para mexer nele.
// Aqui são duas listas (hora e minuto): escolheu, já está valendo, sem botão de confirmar.
// Mesmo valor do campo antigo: "HH:MM" ou "" (vazio).

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTOS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

export default function CampoHora({ value, onChange, style, className, rotulo }: {
  value: string
  onChange: (v: string) => void
  /** o mesmo estilo dos outros campos da tela (altura, borda, fonte) */
  style: React.CSSProperties
  className?: string
  /** nome do campo para leitor de tela ("Hora início") */
  rotulo?: string
}) {
  const [h, m] = /^\d{2}:\d{2}/.test(value || '') ? value.slice(0, 5).split(':') : ['', '']
  const lista: React.CSSProperties = { ...style, flex: 1, minWidth: 0, padding: '0 4px', textAlign: 'center', textAlignLast: 'center' }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
      <select value={h} className={className} style={lista} aria-label={rotulo ? `${rotulo}: hora` : 'Hora'}
        // escolheu a hora sem minuto: começa em 00 (o técnico ajusta depois); "--" limpa o campo
        onChange={(e) => onChange(e.target.value ? `${e.target.value}:${m || '00'}` : '')}>
        <option value="">--</option>
        {HORAS.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <span style={{ fontSize: 16, fontWeight: 600 }}>:</span>
      <select value={m} className={className} style={lista} disabled={!h} aria-label={rotulo ? `${rotulo}: minuto` : 'Minuto'}
        onChange={(e) => onChange(`${h}:${e.target.value}`)}>
        <option value="" disabled>--</option>
        {MINUTOS.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  )
}
