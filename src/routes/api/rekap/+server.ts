import { json } from '@sveltejs/kit';
import { loadDataset } from '#lib/server/sheet-data';

export const GET = async () => {
  const dataset = await loadDataset();
  return json(dataset, {
    headers: {
      'Cache-Control': 'no-store, max-age=0'
    }
  });
};
