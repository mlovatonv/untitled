// Idempotent seed: only the goals, projected income and budget the user specified. No balances or transactions.
import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const categories = [
  'Finanzas',
  'Seguridad digital',
  'Vivienda',
  'Alimentación',
  'Salud',
  'Deporte',
  'Trabajo',
  'Desarrollo profesional',
  'Relaciones personales',
  'Ocio',
  'Pertenencias y mantenimiento',
]

const goals: Record<string, string[]> = {
  Vivienda: ['Consolidar mi independencia', 'Mantener gastos de vivienda bajos', 'Crear un ambiente cómodo y funcional', 'Evitar comprar pertenencias innecesarias'],
  Finanzas: [
    'Reducir gastos fijos',
    'Preservar mi patrimonio',
    'Mantener un fondo de emergencia',
    'Optimizar comisiones de transferencias y conversiones',
    'Registrar rendimientos de cuentas e inversiones',
    'Controlar gastos en efectivo',
  ],
  Alimentación: [
    'Mantener un presupuesto de S/ 600 mensuales',
    'Consumir aproximadamente 90–100 g de proteína diarios',
    'No consumir lácteos',
    'Priorizar alimentos económicos y nutritivos',
    'Preparar comidas en casa',
    'Consumir pescado azul regularmente',
  ],
  Salud: ['Dormir adecuadamente', 'Mantener una rutina sostenible', 'Registrar medicamentos y suplementos actuales (sin cambios de dosis)'],
  Deporte: ['Mantener masa muscular', 'Practicar natación, running, ciclismo y fuerza'],
  'Seguridad digital': [
    'Inventariar mis cuentas digitales',
    'Asegurar todas mis contraseñas',
    'Eliminar contraseñas reutilizadas',
    'Activar autenticación de dos factores',
    'Revisar sesiones activas',
    'Organizar métodos de recuperación y backups',
    'No almacenar contraseñas ni secretos en esta aplicación',
  ],
  'Pertenencias y mantenimiento': [
    'Cambiar la batería de mi iPhone 6',
    'Configurar el iPhone 6 como teléfono secundario para salir (considerar limitaciones de seguridad y actualizaciones)',
    'Cambiar la batería de mi iPhone 12',
    'Mantener un inventario de dispositivos y pertenencias',
    'Registrar costos y fechas de mantenimiento',
  ],
  Trabajo: ['Mantener ingresos freelance estables', 'Organizar proyectos y entregables'],
  'Desarrollo profesional': ['Mejorar mis habilidades profesionales sin saturarme'],
}

const budget: [string, string][] = [
  ['Alquiler de habitación en Barranco (servicios incluidos)', '1100'],
  ['Alimentación', '600'],
  ['Salud y deporte', '250'],
  ['Transporte', '100'],
  ['Ocio e imprevistos', '300'],
]
const income = [
  { name: 'Trabajo freelance', currency: 'USD' as const, grossAmount: '3000', notes: 'Recibido inicialmente vía Binance. Registrar comisiones reales de transferencia y conversión.' },
  { name: 'Alquiler de propiedad', currency: 'PEN' as const, grossAmount: '1500', notes: 'Bruto. Registrar mantenimiento e impuestos reales.' },
]
const routines = [
  { name: 'Diaria esencial', frequency: 'DAILY' as const, essential: true, items: ['Proteína ~90–100 g', 'Comida preparada en casa', 'Dormir a una hora razonable'] },
  { name: 'Semanal', frequency: 'WEEKLY' as const, essential: true, items: ['Revisión semanal', 'Planificar comidas y compras', 'Revisar efectivo disponible'] },
  {
    name: 'Mensual',
    frequency: 'MONTHLY' as const,
    essential: true,
    items: ['Actualizar saldos de cuentas', 'Actualizar tipos de cambio', 'Registrar rendimientos recibidos', 'Revisar presupuesto del mes'],
  },
]

async function main() {
  const cat: Record<string, string> = {}
  for (const [i, name] of categories.entries()) {
    cat[name] = (await prisma.category.upsert({ where: { name }, create: { name, sortOrder: i }, update: {} })).id
  }
  for (const [c, titles] of Object.entries(goals)) {
    for (const [i, title] of titles.entries()) {
      await prisma.goal.upsert({ where: { categoryId_title: { categoryId: cat[c], title } }, create: { categoryId: cat[c], title, sortOrder: i }, update: {} })
    }
  }
  for (const [i, [name, monthlyAmount]] of budget.entries()) {
    await prisma.budgetItem.upsert({ where: { name }, create: { name, monthlyAmount, sortOrder: i }, update: {} })
  }
  for (const s of income) await prisma.incomeSource.upsert({ where: { name: s.name }, create: s, update: {} })
  for (const [i, rt] of routines.entries()) {
    if (await prisma.routine.findUnique({ where: { name: rt.name } })) continue
    await prisma.routine.create({ data: { name: rt.name, frequency: rt.frequency, essential: rt.essential, sortOrder: i, items: { create: rt.items.map((label, j) => ({ label, sortOrder: j })) } } })
  }
  for (const name of ['iPhone 6', 'iPhone 12']) {
    if (!(await prisma.inventoryItem.findFirst({ where: { name } }))) await prisma.inventoryItem.create({ data: { name, categoryId: cat['Pertenencias y mantenimiento'] } })
  }
  console.log('seed ok')
}
main().finally(() => prisma.$disconnect())
