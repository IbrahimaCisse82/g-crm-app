import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/** Champ de recherche d'une page, pré-rempli par la recherche globale (?q=…). */
export function useUrlSearch(): [string, (v: string) => void] {
  const { search: qs } = useLocation();
  const fromUrl = new URLSearchParams(qs).get('q') || '';
  const [value, setValue] = useState(fromUrl);
  useEffect(() => { if (fromUrl) setValue(fromUrl); }, [fromUrl]);
  return [value, setValue];
}
