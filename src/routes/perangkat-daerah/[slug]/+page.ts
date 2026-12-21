import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, parent }) => {
  const { dataset } = await parent();
  const unit = dataset.units.find((item) => item.id === params.slug);
  if (!unit) {
    error(404, 'Perangkat daerah tidak ditemukan');
  }
  return { unit };
};
