import { Experience } from '@/components/Experience'
import { toVariant } from '@/scene/variants'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { v } = await searchParams
  const id = toVariant(v)
  return <Experience key={id} id={id} />
}
