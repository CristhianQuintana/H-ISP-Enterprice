import { config } from 'dotenv'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

config()

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

try {
  const suppliers = await prisma.supplier.count()
  const services = await prisma.supplierService.count()
  const records = await prisma.companyServiceRecord.count()
  const contracts = await prisma.commercialContract.count()
  const flows = await prisma.contractFlowInstance.count()
  const tasks = await prisma.workTask.count()
  const orders = await prisma.workOrder.count()
  const locations = await prisma.technicianLocationReport.count()

  console.log(
    JSON.stringify(
      {
        suppliers,
        supplierServices: services,
        companyServiceRecords: records,
        commercialContracts: contracts,
        contractFlowInstances: flows,
        workTasks: tasks,
        workOrders: orders,
        technicianLocationReports: locations,
      },
      null,
      2,
    ),
  )
  console.log('Prisma smoke OK')
} catch (error) {
  console.error('Prisma smoke FAILED:', error.message)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
