import { NextResponse } from 'next/server'
import { exigirUsuario } from '@/lib/apiAuth'
import { receberNovaVersao, anexarPdfVersao } from '@/lib/relatorioVersao'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Nova versão do relatório já enviado (José, 08/12/2026): fica pendente até o Pós-Vendas aprovar no Portal.
// Precisa de internet e de login válido (diferente do envio normal, não vai para a fila do celular).
export async function POST(request: Request) {
  const u = await exigirUsuario(request)
  if (u instanceof NextResponse) return u
  const body = await request.json().catch(() => null) as { payload?: Record<string, unknown>; oQueMudou?: string } | null
  const payload = body?.payload
  const os = typeof payload?.Ordem_Servico === 'string' ? payload.Ordem_Servico.trim() : ''
  if (!payload || !/^OS-\d+$/.test(os)) return NextResponse.json({ ok: false, erro: 'relatório sem número de OS' }, { status: 400 })
  const r = await receberNovaVersao({
    os, payload, oQueMudou: String(body?.oQueMudou || ''),
    tecnicoNome: u.nome, nomes: u.nomes, isAdmin: u.isAdmin, userId: u.userId,
  })
  return NextResponse.json(r, { status: r.ok ? 200 : 409 })
}

// O PDF da versão é gerado no celular (como o do relatório normal) e o link é gravado aqui.
export async function PATCH(request: Request) {
  const u = await exigirUsuario(request)
  if (u instanceof NextResponse) return u
  const body = await request.json().catch(() => null) as { id?: number; pdfUrl?: string } | null
  if (!body?.id || !body.pdfUrl) return NextResponse.json({ ok: false, erro: 'faltou id ou pdfUrl' }, { status: 400 })
  const r = await anexarPdfVersao({ id: Number(body.id), pdfUrl: String(body.pdfUrl), userId: u.userId, isAdmin: u.isAdmin })
  return NextResponse.json(r, { status: r.ok ? 200 : 409 })
}
