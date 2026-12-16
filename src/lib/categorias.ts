export type Grupo = 'Fijo' | 'Variable' | 'Ingreso' | 'Ahorro' | 'Interno';

export interface CategoriaBase {
  codigo: string;
  nombre: string;
  incluye: string;
  grupo: Grupo;
}

export const CATEGORIAS_INICIALES: CategoriaBase[] = [
  { codigo: 'HO', nombre: 'Hogar', incluye: 'alquiler, gastos comunes, mantenimiento, muebles', grupo: 'Fijo' },
  { codigo: 'SE', nombre: 'Servicios', incluye: 'UTE, OSE, Antel, internet, celular', grupo: 'Fijo' },
  { codigo: 'SU', nombre: 'Supermercado', incluye: 'super, almacén, feria, carnicería', grupo: 'Variable' },
  { codigo: 'CO', nombre: 'Comida afuera', incluye: 'restaurantes, delivery, café', grupo: 'Variable' },
  { codigo: 'FA', nombre: 'Farmacia', incluye: 'remedios, perfumería de farmacia', grupo: 'Variable' },
  { codigo: 'SA', nombre: 'Salud', incluye: 'mutualista, emergencia móvil, consultas, análisis', grupo: 'Fijo' },
  { codigo: 'VE', nombre: 'Vehículo', incluye: 'combustible, patente, seguro, service, peajes, estacionamiento', grupo: 'Variable' },
  { codigo: 'VT', nombre: 'Viajes y transporte', incluye: 'ómnibus, taxi y apps, pasajes, alojamiento', grupo: 'Variable' },
  { codigo: 'ED', nombre: 'Educación', incluye: 'cuotas, cursos, libros', grupo: 'Fijo' },
  { codigo: 'RO', nombre: 'Ropa y cuidado personal', incluye: 'ropa, calzado, peluquería', grupo: 'Variable' },
  { codigo: 'OC', nombre: 'Ocio y suscripciones', incluye: 'salidas, streaming, deporte, gimnasio', grupo: 'Variable' },
  { codigo: 'MA', nombre: 'Mascotas', incluye: 'veterinaria, comida, accesorios', grupo: 'Variable' },
  { codigo: 'RE', nombre: 'Regalos', incluye: 'regalos, donaciones', grupo: 'Variable' },
  { codigo: 'IC', nombre: 'Impuestos y comisiones', incluye: 'IRPF, contribución, comisiones bancarias, intereses', grupo: 'Fijo' },
  { codigo: 'OT', nombre: 'Otros', incluye: 'lo que no entra en ninguna', grupo: 'Variable' },
  { codigo: 'IN', nombre: 'Ingresos', incluye: 'sueldo, honorarios, reintegros, otros ingresos', grupo: 'Ingreso' },
  { codigo: 'AI', nombre: 'Ahorro e inversión', incluye: 'aportes a Gletir u otras inversiones', grupo: 'Ahorro' },
  { codigo: 'TP', nombre: 'Transferencia propia', incluye: 'entre cuentas propias; no suma como gasto', grupo: 'Interno' },
];
