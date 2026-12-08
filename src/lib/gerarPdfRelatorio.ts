import jsPDF from 'jspdf'
import { minutosDoDia, minutosTrabalhados, horasTexto, type PausaDia } from './diasRelatorio'

interface PecaInfo {
  descricao: string
  codigo: string
  qtdUsada: string
  devolvida: boolean
  qtdDevolvida: string
  origem: 'ppv' | 'manual'
  naoUsada: boolean
  qtdOriginal?: string
}

interface DadosRelatorio {
  // OS info
  ordemServico: string
  cliente: string
  endereco: string
  cidade: string
  tipoServico: string
  projeto: string
  idPPV: string
  status: string

  // Técnicos
  tecResp1: string
  temTec2: boolean
  tecResp2: string

  // Equipamento
  marca: string
  modelo: string
  chassis: string
  horimetro: string
  garantia: boolean
  numPlaca: string
  tratorLocal1: string
  tratorLocal2: string

  // Serviço
  diagnostico: string
  servicoRealizado: string
  tipoRev: string

  // Dias
  dias: ({ data: string; horaInicio: string; horaFim: string; kmTotal: string; virouNoite?: boolean } & PausaDia)[]
  totalHora: string
  totalKm: string

  // Peças
  pecas: PecaInfo[]

  // Fotos (URLs)
  fotoHorimetro: string
  fotoChassis: string
  fotoFrente: string
  fotoDireita: string
  fotoEsquerda: string
  fotoTraseira: string
  fotoVolante: string
  fotoFalha1: string
  fotoFalha2: string
  fotoFalha3: string
  fotoFalha4: string
  fotoPecaNova1: string
  fotoPecaNova2: string
  fotoPecaInstalada1: string
  fotoPecaInstalada2: string

  // Fotos extras de serviço (URLs ou base64)
  fotosExtras?: string[]

  // Assinaturas (base64)
  assCliente: string
  assTecnico: string

  // Local do serviço
  fazenda: string
  cidadeServico: string

  // Responsável
  nomResp: string
  data: string

  // Relatório PALIATIVO (José, 05/11/2026): título próprio + por que não terminou
  paliativoMotivo?: string

  // Se true, não faz download, só retorna o blob
  apenasBlob?: boolean

  // Função customizada para baixar fotos (ex: via Supabase Storage, evitando CORS)
  downloadFoto?: (url: string) => Promise<string | null>
}

const VIDEO_EXTS = /\.(mp4|mov|webm|avi|mkv|3gp)(\?|$)/i
function isVideoUrl(url: string): boolean {
  if (!url) return false
  if (url.startsWith('data:video/')) return true
  return VIDEO_EXTS.test(url)
}

const VERMELHO = '#C41E2A'
const AZUL_ESCURO = '#1E3A5F'
const LARANJA = '#EA580C'
const LARANJA_ESCURO = '#9A3412'
const CINZA = '#6B7280'
const CINZA_CLARO = '#F3F4F6'
const PRETO = '#1F2937'

function formatarDataBR(dateStr: string) {
  if (!dateStr) return '-'
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

async function loadImageAsBase64(url: string, downloadFoto?: (url: string) => Promise<string | null>): Promise<string | null> {
  if (!url) return null
  // Já é base64 — retorna direto
  if (url.startsWith('data:')) return url
  // Ignora blob: URLs que não são válidas fora do navegador
  if (url.startsWith('blob:')) return null

  // Tenta downloader customizado primeiro (Supabase Storage, sem CORS)
  if (downloadFoto) {
    try {
      const result = await downloadFoto(url)
      if (result) return result
    } catch { /* fall through */ }
  }

  try {
    // Tenta fetch (funciona se CORS permite)
    const resp = await fetch(url, { mode: 'cors' })
    if (resp.ok) {
      const blob = await resp.blob()
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = () => resolve(null)
        reader.readAsDataURL(blob)
      })
    }
  } catch {
    // CORS bloqueou, tenta via Image element
  }
  // Fallback: carrega via <img> crossOrigin
  try {
    return await new Promise((resolve) => {
      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = img.naturalWidth
          canvas.height = img.naturalHeight
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.drawImage(img, 0, 0)
            resolve(canvas.toDataURL('image/jpeg', 0.85))
          } else {
            resolve(null)
          }
        } catch {
          resolve(null)
        }
      }
      img.onerror = () => resolve(null)
      // Timeout de 10s
      setTimeout(() => resolve(null), 10000)
      img.src = url
    })
  } catch {
    return null
  }
}

export async function gerarPdfRelatorio(dados: DadosRelatorio) {
  // paliativo em LARANJA (José, 05/11/2026), igual ao cartão no portal; o final segue vermelho/azul
  const paliativo = !!dados.paliativoMotivo
  const COR_DESTAQUE = paliativo ? LARANJA : VERMELHO
  const COR_TITULO = paliativo ? LARANJA_ESCURO : AZUL_ESCURO
  const COR_FAIXA = paliativo ? '#FFEDD5' : '#DBEAFE'
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const marginL = 15
  const marginR = 15
  const contentW = pageW - marginL - marginR
  let y = 15

  const checkNewPage = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage()
      y = 15
    }
  }

  // ============================================
  // HEADER
  // ============================================
  // Tentar carregar logo
  try {
    const logoResp = await fetch('/Logo_Nova.png')
    const logoBlob = await logoResp.blob()
    const logoBase64 = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.readAsDataURL(logoBlob)
    })
    doc.addImage(logoBase64, 'PNG', marginL, y - 2, 40, 12)
  } catch {
    doc.setFontSize(16)
    doc.setTextColor(COR_DESTAQUE)
    doc.text('NOVA TRATORES', marginL, y + 6)
  }

  // Título à direita
  doc.setFontSize(14)
  doc.setTextColor(COR_DESTAQUE)
  doc.text(dados.paliativoMotivo ? 'RELATÓRIO PALIATIVO' : 'RELATÓRIO DE SERVIÇO', pageW - marginR, y + 3, { align: 'right' })
  doc.setFontSize(10)
  doc.setTextColor(CINZA)
  doc.text(`OS: ${dados.ordemServico}`, pageW - marginR, y + 9, { align: 'right' })

  y += 16

  // Linha separadora
  doc.setDrawColor(COR_DESTAQUE)
  doc.setLineWidth(0.8)
  doc.line(marginL, y, pageW - marginR, y)
  y += 6

  // ============================================
  // SEÇÃO: DADOS DA ORDEM
  // ============================================
  const drawSectionTitle = (title: string) => {
    checkNewPage(14)
    doc.setFillColor(COR_TITULO)
    doc.roundedRect(marginL, y, contentW, 7, 1, 1, 'F')
    doc.setFontSize(10)
    doc.setTextColor('#FFFFFF')
    doc.text(title, marginL + 4, y + 5)
    y += 10
  }

  const drawField = (label: string, value: string, x: number, w: number) => {
    doc.setFontSize(8)
    doc.setTextColor(CINZA)
    doc.text(label, x, y)
    doc.setFontSize(10)
    doc.setTextColor(PRETO)
    const lines = doc.splitTextToSize(value || '-', w - 2)
    doc.text(lines, x, y + 4)
    return 4 + lines.length * 4
  }

  const drawRow = (fields: { label: string; value: string }[]) => {
    checkNewPage(16)
    const colW = contentW / fields.length
    let maxH = 0
    for (let i = 0; i < fields.length; i++) {
      const h = drawField(fields[i].label, fields[i].value, marginL + i * colW, colW)
      if (h > maxH) maxH = h
    }
    y += maxH + 4
  }

  // --- Dados da Ordem ---
  drawSectionTitle('DADOS DA ORDEM')

  drawRow([
    { label: 'Ordem de Serviço', value: dados.ordemServico },
    { label: 'Preenchido em', value: formatarDataBR(dados.data) },
    { label: 'Status', value: dados.status },
  ])

  drawRow([
    { label: 'Cliente', value: dados.cliente },
    { label: 'Cidade', value: dados.cidade },
  ])

  if (dados.endereco) {
    drawRow([{ label: 'Endereço', value: dados.endereco }])
  }

  drawRow([
    { label: 'Tipo de Serviço', value: dados.tipoServico },
    { label: 'Projeto / Chassis', value: dados.chassis || dados.projeto || '-' },
    { label: 'PPV', value: dados.idPPV || '-' },
  ])

  const marcaModelo = [dados.marca, dados.modelo].filter(Boolean).join(' / ')
  if (marcaModelo) {
    drawRow([
      { label: 'Marca / Modelo', value: marcaModelo },
      { label: 'Horímetro', value: dados.horimetro || '-' },
    ])
  }

  const fazendaCidade = [dados.fazenda, dados.cidadeServico].filter(Boolean)
  if (fazendaCidade.length > 0) {
    drawRow([
      { label: 'Fazenda', value: dados.fazenda || '-' },
      { label: 'Cidade', value: dados.cidadeServico || '-' },
    ])
  }

  // --- Técnicos ---
  drawSectionTitle('TÉCNICOS')
  if (dados.temTec2) {
    drawRow([
      { label: 'Técnico Responsável', value: dados.tecResp1 },
      { label: 'Técnico 2', value: dados.tecResp2 },
    ])
  } else {
    drawRow([{ label: 'Técnico Responsável', value: dados.tecResp1 }])
  }

  drawRow([
    { label: 'Veículo (Placa)', value: dados.numPlaca || '-' },
  ])

  // --- Equipamento ---
  drawSectionTitle('EQUIPAMENTO')

  drawRow([
    { label: 'Chassis', value: dados.chassis },
    { label: 'Horímetro', value: dados.horimetro },
    { label: 'Garantia', value: dados.garantia ? 'SIM' : 'NÃO' },
  ])

  // --- Diagnóstico e Serviço ---
  drawSectionTitle('DIAGNÓSTICO E SERVIÇO REALIZADO')

  checkNewPage(24)
  doc.setFontSize(8)
  doc.setTextColor(CINZA)
  doc.text('Diagnóstico / Motivo', marginL, y)
  doc.setFontSize(10)
  doc.setTextColor(PRETO)
  const diagLines = doc.splitTextToSize(dados.diagnostico || '-', contentW - 4)
  doc.text(diagLines, marginL, y + 4)
  y += 4 + diagLines.length * 4 + 4

  checkNewPage(24)
  doc.setFontSize(8)
  doc.setTextColor(CINZA)
  doc.text('Serviço Realizado', marginL, y)
  doc.setFontSize(10)
  doc.setTextColor(PRETO)
  const servLines = doc.splitTextToSize(dados.servicoRealizado || '-', contentW - 4)
  doc.text(servLines, marginL, y + 4)
  y += 4 + servLines.length * 4 + 4

  if (dados.paliativoMotivo) {
    drawRow([{ label: 'Serviço não finalizado — motivo', value: dados.paliativoMotivo }])
  }

  if (dados.tipoRev) {
    drawRow([{ label: 'Tipo Revisão', value: dados.tipoRev }])
  }

  // --- Dias / Horas / KM ---
  drawSectionTitle('DIAS DE SERVIÇO')

  // Header da tabela
  checkNewPage(12)
  doc.setFillColor(CINZA_CLARO)
  doc.rect(marginL, y, contentW, 6, 'F')
  doc.setFontSize(8)
  doc.setTextColor(COR_TITULO)
  // início · saiu para almoçar · voltou · fim · horas trabalhadas (já sem o almoço) — José, 08/12/2026
  const cols = [0, 26, 52, 82, 106, 132, 162]
  const headers = ['Data', 'Início', 'Saída almoço', 'Volta', 'Fim', 'Trabalhado', 'Total KM']
  headers.forEach((h, i) => doc.text(h, marginL + cols[i] + 2, y + 4))
  y += 7

  doc.setTextColor(PRETO)
  doc.setFontSize(9)
  for (const dia of dados.dias) {
    checkNewPage(8)
    const semAlmoco = dia.semPausa ? 'não parou' : '-'
    const virouSemConfirmar = minutosDoDia(dia.horaInicio, dia.horaFim).virou && !dia.virouNoite
    const trabalhado = dia.horaInicio && dia.horaFim && !virouSemConfirmar ? horasTexto(minutosTrabalhados(dia.horaInicio, dia.horaFim, dia)) : ''
    doc.text(formatarDataBR(dia.data), marginL + cols[0] + 2, y + 4)
    doc.text(dia.horaInicio || '-', marginL + cols[1] + 2, y + 4)
    doc.text(dia.pausaInicio || semAlmoco, marginL + cols[2] + 2, y + 4)
    doc.text(dia.pausaFim || (dia.semPausa ? '' : '-'), marginL + cols[3] + 2, y + 4)
    doc.text(dia.horaFim || '-', marginL + cols[4] + 2, y + 4)
    doc.text(trabalhado || '-', marginL + cols[5] + 2, y + 4)
    doc.text(dia.kmTotal || '-', marginL + cols[6] + 2, y + 4)
    doc.setDrawColor('#E5E7EB')
    doc.setLineWidth(0.2)
    doc.line(marginL, y + 6, pageW - marginR, y + 6)
    y += 7
  }

  // Totais
  checkNewPage(10)
  doc.setFillColor(COR_FAIXA)
  doc.rect(marginL, y, contentW, 7, 'F')
  doc.setFontSize(9)
  doc.setTextColor(COR_TITULO)
  doc.text(`Total Horas: ${dados.totalHora || '-'}`, marginL + 4, y + 5)
  doc.text(`Total KM: ${dados.totalKm || '-'}`, marginL + 70, y + 5)
  y += 12

  // --- Peças ---
  if (dados.pecas.length > 0) {
    drawSectionTitle('PEÇAS')

    checkNewPage(10)
    doc.setFillColor(CINZA_CLARO)
    doc.rect(marginL, y, contentW, 6, 'F')
    doc.setFontSize(7)
    doc.setTextColor(COR_TITULO)
    const pCols = [0, 28, 98, 118, 138]
    const pHeaders = ['Código', 'Descrição', 'Qtd Enviada', 'Qtd Usada', 'Situação']
    pHeaders.forEach((h, i) => doc.text(h, marginL + pCols[i] + 2, y + 4))
    y += 7

    doc.setFontSize(8)
    for (const peca of dados.pecas) {
      const qtdOriginal = parseFloat(peca.qtdOriginal || peca.qtdUsada || '') || 0
      const naoUsou = peca.naoUsada === true
      const devolveu = peca.devolvida === true
      const devNum = parseFloat(peca.qtdDevolvida || '') || 0

      let qtdUsadaReal: number
      let situacao: string
      let situacaoCor: string

      if (naoUsou) {
        qtdUsadaReal = 0
        situacao = 'NÃO USADA'
        situacaoCor = '#DC2626'
      } else if (devolveu && devNum > 0) {
        qtdUsadaReal = qtdOriginal - devNum
        situacao = `DEVOLVEU ${devNum}`
        situacaoCor = '#D97706'
      } else {
        qtdUsadaReal = parseFloat(peca.qtdUsada || '') || 0
        situacao = 'Usada'
        situacaoCor = '#059669'
      }

      const codeLines = doc.splitTextToSize(peca.codigo || '-', pCols[1] - pCols[0] - 3)
      const descLines = doc.splitTextToSize(peca.descricao || '-', pCols[2] - pCols[1] - 3)
      const rowLines = Math.max(codeLines.length, descLines.length)
      checkNewPage(4 + rowLines * 3.5)

      if (naoUsou || (devolveu && devNum > 0)) {
        doc.setFillColor(naoUsou ? '#FEF2F2' : '#FFFBEB')
        doc.rect(marginL, y, contentW, 4 + rowLines * 3.5, 'F')
      }

      doc.setTextColor(PRETO)
      doc.text(codeLines, marginL + pCols[0] + 2, y + 4)
      doc.text(descLines, marginL + pCols[1] + 2, y + 4)
      doc.text(String(qtdOriginal), marginL + pCols[2] + 2, y + 4)
      doc.text(String(qtdUsadaReal), marginL + pCols[3] + 2, y + 4)
      doc.setFontSize(7)
      doc.setTextColor(situacaoCor)
      doc.text(situacao, marginL + pCols[4] + 2, y + 4)
      doc.setFontSize(8)
      const rowH = 4 + rowLines * 3.5
      doc.setDrawColor('#E5E7EB')
      doc.setLineWidth(0.2)
      doc.line(marginL, y + rowH, pageW - marginR, y + rowH)
      y += rowH + 1
    }
    y += 4
  }

  // --- Fotos ---
  const fotos: { label: string; url: string }[] = [
    { label: 'Horímetro', url: dados.fotoHorimetro },
    { label: 'Chassis', url: dados.fotoChassis },
    { label: 'Frente', url: dados.fotoFrente },
    { label: 'Direita', url: dados.fotoDireita },
    { label: 'Esquerda', url: dados.fotoEsquerda },
    { label: 'Traseira', url: dados.fotoTraseira },
    { label: 'Volante', url: dados.fotoVolante },
    { label: 'Falha 1', url: dados.fotoFalha1 },
    { label: 'Falha 2', url: dados.fotoFalha2 },
    { label: 'Falha 3', url: dados.fotoFalha3 },
    { label: 'Falha 4', url: dados.fotoFalha4 },
    { label: 'Peça Nova 1', url: dados.fotoPecaNova1 },
    { label: 'Peça Nova 2', url: dados.fotoPecaNova2 },
    { label: 'Peça Instalada 1', url: dados.fotoPecaInstalada1 },
    { label: 'Peça Instalada 2', url: dados.fotoPecaInstalada2 },
    ...(dados.fotosExtras || []).map((url, i) => ({ label: `Serviço ${i + 1}`, url })),
  ].filter(f => f.url)

  if (fotos.length > 0) {
    drawSectionTitle('FOTOS / VÍDEOS')
    const fotoW = (contentW - 10) / 3
    const fotoH = fotoW * 0.75
    let col = 0

    for (const foto of fotos) {
      if (col === 3) { col = 0; y += fotoH + 12 }
      checkNewPage(fotoH + 14)

      const x = marginL + col * (fotoW + 5)

      // Label
      doc.setFontSize(7)
      doc.setTextColor(CINZA)
      doc.text(foto.label, x, y)

      if (isVideoUrl(foto.url)) {
        doc.setFillColor('#F3F4F6')
        doc.roundedRect(x, y + 2, fotoW, fotoH, 2, 2, 'F')
        doc.setFontSize(9)
        doc.setTextColor(COR_TITULO)
        doc.text('Vídeo anexado', x + fotoW / 2, y + 2 + fotoH / 2 - 3, { align: 'center' })
        doc.setFontSize(7)
        doc.setTextColor(CINZA)
        doc.text('(ver no sistema)', x + fotoW / 2, y + 2 + fotoH / 2 + 4, { align: 'center' })
      } else {
        const imgData = await loadImageAsBase64(foto.url, dados.downloadFoto)
        if (imgData) {
          try {
            doc.addImage(imgData, 'JPEG', x, y + 2, fotoW, fotoH)
          } catch {
            doc.setDrawColor('#E5E7EB')
            doc.rect(x, y + 2, fotoW, fotoH)
            doc.setFontSize(8)
            doc.setTextColor('#D1D5DB')
            doc.text('Erro ao carregar', x + fotoW / 2, y + 2 + fotoH / 2, { align: 'center' })
          }
        } else {
          doc.setDrawColor('#E5E7EB')
          doc.rect(x, y + 2, fotoW, fotoH)
          doc.setFontSize(8)
          doc.setTextColor('#D1D5DB')
          doc.text('Foto', x + fotoW / 2, y + 2 + fotoH / 2, { align: 'center' })
        }
      }
      col++
    }
    y += fotoH + 14
  }

  // --- Assinaturas ---
  checkNewPage(50)
  drawSectionTitle('ASSINATURAS')

  const assW = (contentW - 10) / 2

  // Assinatura do cliente
  doc.setFontSize(8)
  doc.setTextColor(CINZA)
  doc.text('Assinatura do Cliente', marginL, y)
  // a assinatura pode vir como imagem (base64) ou como link do storage: o jsPDF só desenha a imagem
  const assClienteImg = await loadImageAsBase64(dados.assCliente || '', dados.downloadFoto)
  const assTecnicoImg = await loadImageAsBase64(dados.assTecnico || '', dados.downloadFoto)
  const formatoImg = (d: string) => (d.startsWith('data:image/jpeg') || d.startsWith('data:image/jpg') ? 'JPEG' : 'PNG')
  if (assClienteImg) {
    try {
      doc.addImage(assClienteImg, formatoImg(assClienteImg), marginL, y + 2, assW, 25)
    } catch { /* */ }
  } else {
    doc.setDrawColor('#E5E7EB')
    doc.rect(marginL, y + 2, assW, 25)
  }

  // Assinatura do técnico
  doc.text('Assinatura do Técnico', marginL + assW + 10, y)
  if (assTecnicoImg) {
    try {
      doc.addImage(assTecnicoImg, formatoImg(assTecnicoImg), marginL + assW + 10, y + 2, assW, 25)
    } catch { /* */ }
  } else {
    doc.setDrawColor('#E5E7EB')
    doc.rect(marginL + assW + 10, y + 2, assW, 25)
  }

  y += 32

  // Nomes sob assinnaturas
  doc.setDrawColor(PRETO)
  doc.setLineWidth(0.3)
  doc.line(marginL, y, marginL + assW, y)
  doc.line(marginL + assW + 10, y, pageW - marginR, y)

  doc.setFontSize(9)
  doc.setTextColor(PRETO)
  doc.text(dados.nomResp || 'Cliente', marginL + assW / 2, y + 5, { align: 'center' })
  doc.text(dados.tecResp1 || 'Técnico', marginL + assW + 10 + assW / 2, y + 5, { align: 'center' })

  y += 12

  // --- Rodapé ---
  const pageH = doc.internal.pageSize.getHeight()
  doc.setFontSize(7)
  doc.setTextColor(CINZA)
  doc.text(
    'Nova Tratores Máquinas Agrícolas — Av. São Sebastião, 1065 - Vila Campos, Piraju - SP | (14) 3351-1200',
    pageW / 2, pageH - 8, { align: 'center' }
  )
  doc.text(
    `Gerado em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    pageW / 2, pageH - 4, { align: 'center' }
  )

  // Retornar blob e opcionalmente baixar
  const blob = doc.output('blob')
  if (!dados.apenasBlob) {
    doc.save(`Relatorio_OS_${dados.ordemServico}.pdf`)
  }
  return blob
}
