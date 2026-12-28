import { Module } from '@nestjs/common';
import { WarehouseController } from './warehouse.controller';
import { WarehouseMovementsService } from './warehouse-movements.service';
import { WarehouseService } from './warehouse.service';

@Module({
  controllers: [WarehouseController],
  providers: [WarehouseService, WarehouseMovementsService],
})
export class WarehouseModule {}
