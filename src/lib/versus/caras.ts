import { getAvatarUrl, getSafeAvatarId } from '@/lib/avatar'

/** Los retratos de los bots históricos (13 a 17) no están entre los que se pueden elegir: van con la web. */
export const urlCara = (id: number): string => (id >= 13 && id <= 17 ? `/versus/avatares/${id}.webp` : getAvatarUrl(getSafeAvatarId(id)))
