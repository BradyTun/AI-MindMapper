import { EditorLoader } from '@/components/editor';
export default async function MapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorLoader id={id} />;
}
