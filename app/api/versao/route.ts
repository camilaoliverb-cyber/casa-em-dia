// Diz qual versão do app está publicada (o celular compara e recarrega se estiver velho)
import { APP_VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ v: APP_VERSION }, { headers: { 'Cache-Control': 'no-store' } });
}
