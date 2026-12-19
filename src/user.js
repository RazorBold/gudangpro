import { createContext, useContext } from 'react';

export const UserCtx = createContext(null);
export const useUser = () => useContext(UserCtx);
export const PERAN = { pemilik: 'Pemilik', admin: 'Admin gudang', kepala: 'Kepala gudang', supir: 'Supir' };
