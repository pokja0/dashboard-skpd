import { loadDataset } from '#lib/server/sheet-data';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, setHeaders }) => {
  setHeaders({
    'Cache-Control': 'no-store, max-age=0'
  });
  const dataset = await loadDataset();
  return {
    user: locals.user,
    dataset
  };
};
