import { NextResponse } from 'next/server'
import { getIdvpData, IdvpMissingError } from '@/lib/idvp/csvStore'
import { parseIdvpQuery, runIdvpQuery } from '@/lib/idvp/query'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  let data
  try {
    data = await getIdvpData()
  } catch (err) {
    if (err instanceof IdvpMissingError) {
      return NextResponse.json(
        { error: err.message, missing: true, csvPath: err.csvPath },
        { status: 404 },
      )
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }

  try {
    const query = parseIdvpQuery(new URL(req.url).searchParams)
    return NextResponse.json(runIdvpQuery(data, query))
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 },
    )
  }
}
