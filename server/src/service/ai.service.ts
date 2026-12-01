import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import OpenAI from 'openai';
import { Invoice } from '../domain/invoice.entity';
import { Person } from '../domain/person.entity';

@Injectable()
export class AiService {
  private readonly logger = new Logger('AiService');
  private get openai(): OpenAI {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new ServiceUnavailableException('Public FAQ indexing is not configured');
    return new OpenAI({apiKey:key});
  }

  constructor(
    @InjectRepository(Invoice) private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(Person) private readonly personRepository: Repository<Person>,
    private readonly dataSource: DataSource,
  ) {

  }

  private validateMessage(message: string) {
    if (typeof message !== 'string' || !message.trim() || message.length > 1000) throw new BadRequestException('Invalid message');
  }

  private normalize(message: string): string {
    return message.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  private guidance(message: string): string | undefined {
    const text = this.normalize(message);
    if (/soporte|contact|telefono|atencion|correo|ayuda humana/.test(text)) {
      return 'Línea de atención: 3152161210. Comunícate con esta línea para recibir soporte del acueducto.';
    }
    if (/como.*pag|donde.*pag|metodos? de pago|pagar.*factura/.test(text)) {
      return 'Para pagar, abre Pagos, selecciona una factura pendiente y pulsa el botón de Bold. Al completar el pago, vuelve al comercio para verificar su estado. Si necesitas ayuda, llama al 3152161210.';
    }
    return undefined;
  }

  async chat(userId: number, message: string): Promise<{ reply: string }> {
    this.validateMessage(message);
    const guidance = this.guidance(message);
    if (guidance) return { reply: guidance };
    // Resolve identity exclusively from the authenticated session, never from the prompt.
    const person = await this.personRepository.findOne({ where: { userId: String(userId) } });
    if (!person) return { reply: 'Tu cuenta no tiene un suscriptor vinculado. Comunícate con la línea de atención 3152161210.' };
    const invoices = await this.invoiceRepository.find({ where: { person: { id: person.id } }, order: { issueDate: 'DESC', id: 'DESC' } });
    return { reply: this.localAnswer(message, person, invoices) };
  }

  async adminChat(message: string): Promise<{ reply: string }> {
    this.validateMessage(message);
    const guidance = this.guidance(message);
    if (guidance) return { reply: guidance };
    const document = message.match(/\b\d{6,12}\b/)?.[0];
    if (!document) return { reply: 'Indica la cédula del suscriptor junto con tu consulta sobre saldo, facturas pagadas o consumo.' };
    const person = await this.personRepository.findOne({ where: { documentNumber: document } });
    if (!person) return { reply: 'No se encontró el suscriptor.' };
    const invoices = await this.invoiceRepository.find({ where: { person: { id: person.id } }, order: { issueDate: 'DESC', id: 'DESC' } });
    return { reply: this.localAnswer(message, person, invoices) };
  }

  private localAnswer(message: string, person: Person, invoices: Invoice[]): string {
    const text = this.normalize(message);
    const name = person.fullName;
    const money = (value: number) => '$' + value.toLocaleString('es-CO', { maximumFractionDigits: 2 }) + ' COP';
    const pending = invoices.filter(invoice => invoice.status === 'PENDING');
    const paid = invoices.filter(invoice => invoice.status === 'PAID');
    const total = (items: Invoice[]) => items.reduce((sum, invoice) => sum + Math.round(Number(invoice.amountDue) * 100), 0) / 100;
    const detail = (items: Invoice[]) => items.slice(0, 5).map(invoice =>
      'Factura #' + invoice.id + ' (' + String(invoice.issueDate).slice(0, 10) + '): ' + money(Number(invoice.amountDue)),
    ).join('\n');
    if (/consum|m3|m³|metros|agua gast|gaste/.test(text)) {
      const billed = invoices.filter(invoice => invoice.status !== 'CANCELLED');
      if (!billed.length) return name + ', todavía no tienes consumo facturado registrado.';
      const recent = billed.slice(0, 5);
      return name + ', estos son tus últimos consumos facturados:\n' + recent.map(invoice =>
        String(invoice.issueDate).slice(0, 10) + ': ' + Number(invoice.consumptionM3).toLocaleString('es-CO') + ' m³ (factura #' + invoice.id + ').',
      ).join('\n') + '\nEl consumo corresponde a cada factura, no al valor acumulado del medidor.';
    }
    if (/pagad|pagos|pague|abono|cancelad/.test(text)) {
      return paid.length
        ? name + ', tienes ' + paid.length + ' facturas pagadas por ' + money(total(paid)) + '. Últimas facturas pagadas:\n' + detail(paid)
        : name + ', no tienes facturas registradas como pagadas.';
    }
    if (/deud|saldo|debo|pendiente|mora/.test(text)) {
      return pending.length
        ? name + ', tienes ' + pending.length + ' facturas pendientes. Tu saldo pendiente total es ' + money(total(pending)) + '.\n' + detail(pending)
        : name + ', no tienes facturas pendientes de pago.';
    }
    if (/factur|recibo|cuenta|\bcedula\b|\b\d{6,12}\b/.test(text)) {
      if (!invoices.length) return name + ', no tienes facturas registradas.';
      return name + ', tienes ' + invoices.length + ' facturas: ' + paid.length + ' pagadas y ' + pending.length + ' pendientes. Saldo pendiente: ' + money(total(pending)) + '. Últimas facturas:\n' + invoices.slice(0, 5).map(invoice =>
        detail([invoice]) + ' — ' + ({ PAID: 'Pagada', PENDING: 'Pendiente', CANCELLED: 'Cancelada' }[invoice.status] ?? invoice.status),
      ).join('\n');
    }
    return name + ', puedo consultar tu saldo pendiente, tus facturas pagadas y tu consumo facturado, o explicarte cómo pagar. Pulsa «Volver a preguntar» y elige una de estas consultas. Línea de atención: 3152161210.';
  }

  async indexDocument(content: string, metadata: Record<string, any> = {}): Promise<void> {
    const embedding = await this.embed(content);
    await this.dataSource.query(
      `INSERT INTO document_embeddings (content, embedding, metadata) VALUES ($1, $2::vector, $3)`,
      [content, `[${embedding.join(',')}]`, JSON.stringify(metadata)],
    );
  }

  async seedFaqs(): Promise<number> {
    const faqs = [
      'Para pagar tu factura usa el botón Bold en la sección Pagos de la plataforma.',
      'El estado de una factura puede ser: PENDING (pendiente), PAID (pagada) o CANCELLED (cancelada).',
      'Si tu factura está vencida (en mora), aún puedes pagarla desde la plataforma.',
      'El monto incluye el consumo del período y los impuestos correspondientes.',
      'El historial de facturas está disponible en la sección Facturas del menú principal.',
      'Los pagos se procesan a través de Bold, pasarela con certificación PCI-DSS.',
      'Tras el pago, el estado de la factura se actualiza automáticamente a PAID.',
      'Si tienes problemas con un pago, contacta a la administración de WatSolution.',
    ];

    let indexed = 0;
    for (const faq of faqs) {
      await this.indexDocument(faq, { type: 'faq' });
      indexed++;
    }
    this.logger.log(`Seeded ${indexed} FAQ documents`);
    return indexed;
  }

  private buildInvoiceContext(invoices: Invoice[]): string {
    if (invoices.length === 0) return 'El usuario no tiene facturas registradas.';
    return invoices
      .map(inv => {
        const year = inv.issueDate ? new Date(inv.issueDate).getFullYear() : new Date().getFullYear();
        const num = `FAC-${year}-${String(inv.id).padStart(3, '0')}`;
        const amount = Number(inv.amountDue).toLocaleString('es-CO');
        const due = inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('es-CO') : 'N/A';
        return `- ${num}: estado=${inv.status}, monto=$${amount} COP, vence=${due}`;
      })
      .join('\n');
  }

  private async searchRelevantDocs(query: string, limit: number): Promise<Array<{ content: string }>> {
    try {
      const embedding = await this.embed(query);
      return await this.dataSource.query(
        `SELECT content FROM document_embeddings ORDER BY embedding <=> $1::vector LIMIT $2`,
        [`[${embedding.join(',')}]`, limit],
      );
    } catch (err) {
      this.logger.warn('Public FAQ search unavailable');
      return [];
    }
  }

  private async embed(text: string): Promise<number[]> {
    const res = await this.openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: text.slice(0, 8000),
    });
    return res.data[0].embedding;
  }
}
