import { redirect } from 'next/navigation';
import { getProfileBySubid } from '@/db';
import { appendTrackingParams, newClickId, normalizeSlug } from '@/lib/config';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ subid?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawSubid = Array.isArray(params.subid) ? params.subid[0] : params.subid;

  if (rawSubid) {
    const profile = await getProfileBySubid(normalizeSlug(rawSubid, ''));
    if (profile) {
      if (profile.flowType === 'redirect') {
        redirect(`/r/direct?subid=${encodeURIComponent(profile.subid)}`);
      }
      redirect(
        appendTrackingParams(profile.bridgeUrl, {
          subid: profile.subid,
          clickId: newClickId(),
        }),
      );
    }
  }

  redirect('/painel');
}
