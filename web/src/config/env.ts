// Sem valor padrão: um endereço fixo faria este front conversar com a API de outra cópia.
const apiUrl: string | undefined = import.meta.env.VITE_API_URL

if (!apiUrl) throw new Error('VITE_API_URL não definida. Suba com: node scripts/subir.mjs')

export const API_URL = apiUrl
