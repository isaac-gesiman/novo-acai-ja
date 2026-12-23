import { Module } from '@nestjs/common';
import { AdminCouriersController } from './admin-couriers.controller';
import { CouriersController } from './couriers.controller';
import { CouriersService } from './couriers.service';

@Module({
  controllers: [CouriersController, AdminCouriersController],
  providers: [CouriersService],
  exports: [CouriersService],
})
export class CouriersModule {}
