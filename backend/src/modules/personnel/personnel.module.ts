import { Module } from '@nestjs/common';
import { EmployeeController } from './employee.controller';
import { EmployeeService } from './employee.service';
import { PayrollController } from './payroll.controller';
import { PayrollService } from './payroll.service';

@Module({
  controllers: [EmployeeController, PayrollController],
  providers: [EmployeeService, PayrollService],
})
export class PersonnelModule {}
