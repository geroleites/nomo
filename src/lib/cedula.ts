/** Valida una cédula uruguaya por su dígito verificador. Acepta "1.234.567-2" o "12345672". */
export function cedulaValida(texto: string): boolean {
  const n = texto.replace(/\D/g, '');
  if (n.length < 7 || n.length > 8) return false;
  const cuerpo = n.slice(0, -1).padStart(7, '0');
  const pesos = [2, 9, 8, 7, 6, 3, 4];
  const suma = pesos.reduce((s, p, i) => s + p * Number(cuerpo[i]), 0);
  return (10 - (suma % 10)) % 10 === Number(n.at(-1));
}

export function formatearCedula(texto: string): string {
  const n = texto.replace(/\D/g, '');
  if (n.length < 7) return texto;
  const cuerpo = n.slice(0, -1);
  const conPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${conPuntos}-${n.at(-1)}`;
}
