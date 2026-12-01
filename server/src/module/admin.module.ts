import { AuthModule } from './auth.module';
import { TelemetryDemoGateway } from '../web/rest/telemetry-demo.gateway';
import { RoutesController } from '../web/rest/routes.controller';
import { RoutesService } from '../service/routes.service';
import { Testimonial } from '../domain/testimonial.entity';
import { TestimonialController, PublicTestimonialController } from '../web/rest/testimonial.controller';
import { BillingService } from '../service/billing.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../domain/user.entity';
import { Invoice } from '../domain/invoice.entity';
import { Meter } from '../domain/meter.entity';
import { Person } from '../domain/person.entity';
import { ActivityLog } from '../domain/activity-log.entity';
import { AdminController } from '../web/rest/admin.controller';
import { AdminStatsService } from '../service/admin-stats.service';
import { InvoiceService } from '../service/invoice.service';
import { MeterService } from '../service/meter.service';
import { BucketService } from '../service/bucket.service';
import { InvoicePdfService } from '../service/invoice-pdf.service';
import { TankLevelGateway } from '../web/rest/tank-level.gateway';
import { NotificationModule } from './notification.module';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([User, Invoice, Meter, Person, ActivityLog, Testimonial]), NotificationModule],
  controllers: [RoutesController, AdminController, TestimonialController, PublicTestimonialController],
  providers: [
    RoutesService,
    BillingService,
    AdminStatsService,
    InvoiceService,
    MeterService,
    BucketService,
    InvoicePdfService,
    TankLevelGateway,
    TelemetryDemoGateway,
  ],
})
export class AdminModule {}
