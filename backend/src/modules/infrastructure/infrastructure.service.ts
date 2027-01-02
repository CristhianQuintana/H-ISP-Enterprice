import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { geocodeAddress, reverseGeocode, suggestAddresses } from '../../shared/maps/google-maps-client';
import { renderNetworkNodesXlsx } from './network-node-export';
import {
  canAccessCompany,
  hasPermission,
  isGeneralAdministrator,
  type ActorContext,
} from '../identity/domain/authorization';
import { detectImage } from '../personnel/employee-photo';
import type { NetworkNodeDto, NetworkNodeStatusDto, NetworkNodeUpdateDto } from './infrastructure.dto';

const MARKER_PALETTE = [
  '#2877c7',
  '#168f96',
  '#8b63c7',
  '#d99a32',
  '#15966e',
  '#c95d67',
  '#22a6a1',
  '#ba7c4a',
  '#6378c8',
  '#bd659b',
] as const;

const NODE_IMAGE_LIMIT = 8 * 1024 * 1024;

type RequestMeta = { ipAddress: string | null; userAgent: string | null };

@Injectable()
export class InfrastructureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async geocode(
    actor: ActorContext,
    address: string,
    context: { district?: string; province?: string; department?: string } = {},
  ) {
    this.assertMapsAccess(actor);
    const maps = this.config.values.googleMaps;
    return geocodeAddress(maps.backendApiKey, address, maps.timeoutMs, context);
  }

  async suggest(
    actor: ActorContext,
    address: string,
    context: { district?: string; province?: string; department?: string } = {},
  ) {
    this.assertMapsAccess(actor);
    const maps = this.config.values.googleMaps;
    return { items: await suggestAddresses(maps.backendApiKey, { address, ...context }, maps.timeoutMs) };
  }

  async reverseGeocode(actor: ActorContext, latitude: number, longitude: number) {
    this.assertMapsAccess(actor);
    const maps = this.config.values.googleMaps;
    return reverseGeocode(maps.backendApiKey, latitude, longitude, maps.timeoutMs);
  }

  private assertMapsAccess(actor: ActorContext) {
    if (isGeneralAdministrator(actor)) return;
    const codes = [
      'network_nodes.view',
      'network.summary.view',
      'network_nodes.records.view',
      'network_nodes.manage',
      'customers.view',
      'customers.manage',
      'tasks.view',
      'tasks.manage',
    ] as const;
    const companyIds = [
      actor.activeCompanyId,
      ...actor.memberships.map((membership) => membership.companyId),
    ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);
    const allowed = companyIds.some((companyId) => codes.some((code) => hasPermission(actor, code, companyId)));
    if (!allowed) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar geocodificación.', 403);
    }
  }

  async summary(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'network.summary.view');
    const scope = { deletedAt: null, ...this.scope(actor, companyId) };
    const rows = await this.prisma.networkNode.findMany({
      where: scope,
      select: {
        nodeType: true,
        operationalStatus: true,
        district: true,
        zoneLabel: true,
        companyId: true,
        landlordName: true,
        customerId: true,
        agreementCondition: true,
        paymentModality: true,
        amount: true,
      },
    });

    const localities = new Set(
      rows.map((row) => row.district || row.zoneLabel).filter((value): value is string => Boolean(value)),
    );
    const companies = new Set(rows.map((row) => row.companyId));
    const byType = {
      PRIMARY: rows.filter((row) => row.nodeType === 'PRIMARY').length,
      DISTRIBUTION: rows.filter((row) => row.nodeType === 'DISTRIBUTION').length,
      ACCESS: rows.filter((row) => row.nodeType === 'ACCESS').length,
    };
    const byStatus = {
      ACTIVE: rows.filter((row) => row.operationalStatus === 'ACTIVE').length,
      WARNING: rows.filter((row) => row.operationalStatus === 'WARNING').length,
      INACTIVE: rows.filter((row) => row.operationalStatus === 'INACTIVE').length,
      IMPLEMENTING: rows.filter((row) => row.operationalStatus === 'IMPLEMENTING').length,
    };
    const propertyFiles = rows.filter(
      (row) => row.landlordName || row.customerId || row.agreementCondition || row.paymentModality || row.amount != null,
    ).length;

    return {
      total: rows.length,
      localities: localities.size,
      companies: companies.size,
      byType,
      byStatus,
      propertyFiles,
      operative: byStatus.ACTIVE,
    };
  }

  async listNetworkNodes(
    actor: ActorContext,
    query: {
      companyId?: string;
      q?: string;
      status?: string;
      type?: string;
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'network_nodes.records.view');
    const search = query.q?.trim();
    const where: Prisma.NetworkNodeWhereInput = {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.status ? { operationalStatus: query.status } : {}),
      ...(query.type ? { nodeType: query.type } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { zoneLabel: { contains: search, mode: 'insensitive' } },
              { district: { contains: search, mode: 'insensitive' } },
              { province: { contains: search, mode: 'insensitive' } },
              { department: { contains: search, mode: 'insensitive' } },
              { address: { contains: search, mode: 'insensitive' } },
              { landlordName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const paginated = query.page !== undefined || query.pageSize !== undefined;
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 10));
    const page = Math.max(1, query.page || 1);
    const sortBy = query.sortBy || 'name';
    const sortOrder = query.sortOrder === 'desc' ? 'desc' : 'asc';
    const orderBy: Prisma.NetworkNodeOrderByWithRelationInput =
      sortBy === 'code'
        ? { code: sortOrder }
        : sortBy === 'district'
          ? { district: sortOrder }
          : sortBy === 'nodeType'
            ? { nodeType: sortOrder }
            : sortBy === 'operationalStatus'
              ? { operationalStatus: sortOrder }
              : sortBy === 'updatedAt'
                ? { updatedAt: sortOrder }
                : { name: sortOrder };

    const [total, rows] = await Promise.all([
      this.prisma.networkNode.count({ where }),
      this.prisma.networkNode.findMany({
        where,
        orderBy: [orderBy, { code: 'asc' }],
        ...(paginated ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
        include: {
          company: { select: { id: true, legalName: true } },
          customer: { select: { id: true, displayName: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => presentNetworkNode(row, 'list')),
      total,
      page: paginated ? page : 1,
      pageSize: paginated ? pageSize : total || pageSize,
      pageCount: paginated ? Math.max(1, Math.ceil(total / pageSize)) : 1,
      withCoordinates: rows.filter((row) => row.latitude != null && row.longitude != null).length,
      withoutCoordinates: rows.filter((row) => row.latitude == null || row.longitude == null).length,
    };
  }

  async exportNetworkNodes(
    actor: ActorContext,
    query: { companyId?: string; q?: string; status?: string; type?: string },
  ) {
    const listed = await this.listNetworkNodes(actor, { ...query, sortBy: 'name', sortOrder: 'asc' });
    return renderNetworkNodesXlsx(
      listed.items.map((row) => ({
        code: row.code,
        name: row.name,
        nodeTypeLabel: row.nodeTypeLabel,
        companyName: row.companyName,
        operationalStatusLabel: row.operationalStatusLabel,
        department: row.department,
        province: row.province,
        district: row.district,
        address: row.address,
        locationReference: row.locationReference,
        latitude: row.latitude,
        longitude: row.longitude,
        landlordName: row.landlordName,
        createdAt: row.createdAt,
      })),
    );
  }

  async getNetworkNode(actor: ActorContext, id: string) {
    const row = await this.nodeOrThrow(actor, id, 'network_nodes.records.view', true);
    return presentNetworkNode(row, 'detail');
  }

  async createNetworkNode(actor: ActorContext, body: NetworkNodeDto, meta: RequestMeta) {
    this.assert(actor, body.companyId, 'network_nodes.manage');
    this.validateAgreementDates(body.agreementStartedOn, body.agreementEndedOn);
    const coords = this.normalizeCoords(body.latitude, body.longitude);
    await this.assertCustomer(actor, body.companyId, body.customerId);
    const code = await this.nextCode(body.companyId);
    const markerColor = (body.markerColor?.trim() || this.nextMarkerColor(code)).toLowerCase();
    const concepts = normalizeConcepts(body.coveredConcepts);
    const derived = deriveAgreementTexts(body, concepts);

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.networkNode.create({
          data: {
            companyId: body.companyId,
            code,
            name: body.name.trim(),
            nodeType: body.nodeType,
            description: body.description?.trim() || null,
            zoneLabel: body.zoneLabel?.trim() || body.district?.trim() || null,
            department: body.department?.trim() || null,
            province: body.province?.trim() || null,
            district: body.district?.trim() || null,
            locationReference: body.locationReference?.trim() || null,
            address: body.address?.trim() || null,
            latitude: coords.latitude,
            longitude: coords.longitude,
            locationUpdatedAt: coords.latitude != null ? new Date() : null,
            markerColor,
            operationalStatus: body.operationalStatus || 'IMPLEMENTING',
            landlordKind: body.landlordKind || (body.customerId ? 'CUSTOMER' : body.landlordName ? 'EXTERNAL' : null),
            customerId: body.customerId || null,
            landlordName: body.landlordName?.trim() || null,
            landlordDocumentType: body.landlordDocumentType?.trim() || null,
            landlordDocumentNumber: body.landlordDocumentNumber?.trim() || null,
            landlordPhone: body.landlordPhone?.trim() || null,
            landlordEmail: body.landlordEmail?.trim() || null,
            propertyCondition: body.propertyCondition || null,
            paymentModality: body.paymentModality || null,
            amount: body.amount ?? null,
            currency: body.currency || null,
            periodicity: body.periodicity || null,
            coveredConcepts: concepts,
            coveredService: derived.coveredService,
            agreementCondition: derived.agreementCondition,
            economicCondition: derived.economicCondition,
            paymentSummary: derived.paymentSummary,
            agreementStartedOn: toDate(body.agreementStartedOn),
            agreementEndedOn: toDate(body.agreementEndedOn),
            agreementNotes: body.agreementNotes?.trim() || null,
            notes: body.notes?.trim() || null,
            isActive: body.isActive ?? true,
            createdByUserId: actor.userId,
            updatedByUserId: actor.userId,
          },
          include: detailInclude,
        });
        await tx.networkNodeStatusHistory.create({
          data: {
            networkNodeId: created.id,
            previousStatus: null,
            nextStatus: created.operationalStatus,
            reason: 'Registro inicial',
            changedByUserId: actor.userId,
          },
        });
        return created;
      });
      await this.audit(meta, actor, 'network_nodes.created', row.id, row.companyId, { code: row.code });
      return presentNetworkNode(row, 'detail');
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un nodo con ese código en la empresa.');
    }
  }

  async updateNetworkNode(actor: ActorContext, id: string, body: NetworkNodeUpdateDto, meta: RequestMeta) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage', true);
    this.validateAgreementDates(body.agreementStartedOn, body.agreementEndedOn);
    const nextLat = body.latitude !== undefined ? body.latitude : decimalToNumber(current.latitude);
    const nextLng = body.longitude !== undefined ? body.longitude : decimalToNumber(current.longitude);
    const coords = this.normalizeCoords(nextLat, nextLng);
    if (body.customerId !== undefined) await this.assertCustomer(actor, current.companyId, body.customerId);
    const concepts = body.coveredConcepts !== undefined ? normalizeConcepts(body.coveredConcepts) : asStringArray(current.coveredConcepts);
    const merged = {
      ...body,
      paymentModality: body.paymentModality !== undefined ? body.paymentModality : current.paymentModality,
      amount: body.amount !== undefined ? body.amount : decimalToNumber(current.amount),
      currency: body.currency !== undefined ? body.currency : current.currency,
      periodicity: body.periodicity !== undefined ? body.periodicity : current.periodicity,
      propertyCondition: body.propertyCondition !== undefined ? body.propertyCondition : current.propertyCondition,
    };
    const derived = deriveAgreementTexts(merged, concepts);

    try {
      const row = await this.prisma.networkNode.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.nodeType !== undefined ? { nodeType: body.nodeType } : {}),
          ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
          ...(body.department !== undefined ? { department: body.department?.trim() || null } : {}),
          ...(body.province !== undefined ? { province: body.province?.trim() || null } : {}),
          ...(body.district !== undefined ? { district: body.district?.trim() || null } : {}),
          ...(body.locationReference !== undefined ? { locationReference: body.locationReference?.trim() || null } : {}),
          ...(body.zoneLabel !== undefined || body.district !== undefined
            ? { zoneLabel: (body.zoneLabel ?? body.district)?.trim() || current.zoneLabel }
            : {}),
          ...(body.address !== undefined ? { address: body.address?.trim() || null } : {}),
          ...(body.latitude !== undefined || body.longitude !== undefined
            ? {
                latitude: coords.latitude,
                longitude: coords.longitude,
                locationUpdatedAt: coords.latitude != null ? new Date() : null,
              }
            : {}),
          ...(body.markerColor !== undefined
            ? { markerColor: (body.markerColor?.trim() || current.markerColor).toLowerCase() }
            : {}),
          ...(body.operationalStatus !== undefined ? { operationalStatus: body.operationalStatus } : {}),
          ...(body.landlordKind !== undefined ? { landlordKind: body.landlordKind } : {}),
          ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
          ...(body.landlordName !== undefined ? { landlordName: body.landlordName?.trim() || null } : {}),
          ...(body.landlordDocumentType !== undefined
            ? { landlordDocumentType: body.landlordDocumentType?.trim() || null }
            : {}),
          ...(body.landlordDocumentNumber !== undefined
            ? { landlordDocumentNumber: body.landlordDocumentNumber?.trim() || null }
            : {}),
          ...(body.landlordPhone !== undefined ? { landlordPhone: body.landlordPhone?.trim() || null } : {}),
          ...(body.landlordEmail !== undefined ? { landlordEmail: body.landlordEmail?.trim() || null } : {}),
          ...(body.propertyCondition !== undefined ? { propertyCondition: body.propertyCondition } : {}),
          ...(body.paymentModality !== undefined ? { paymentModality: body.paymentModality } : {}),
          ...(body.amount !== undefined ? { amount: body.amount } : {}),
          ...(body.currency !== undefined ? { currency: body.currency } : {}),
          ...(body.periodicity !== undefined ? { periodicity: body.periodicity } : {}),
          ...(body.coveredConcepts !== undefined ? { coveredConcepts: concepts } : {}),
          coveredService: derived.coveredService,
          agreementCondition: derived.agreementCondition,
          economicCondition: derived.economicCondition,
          paymentSummary: derived.paymentSummary,
          ...(body.agreementStartedOn !== undefined ? { agreementStartedOn: toDate(body.agreementStartedOn) } : {}),
          ...(body.agreementEndedOn !== undefined ? { agreementEndedOn: toDate(body.agreementEndedOn) } : {}),
          ...(body.agreementNotes !== undefined ? { agreementNotes: body.agreementNotes?.trim() || null } : {}),
          ...(body.notes !== undefined ? { notes: body.notes?.trim() || null } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          updatedByUserId: actor.userId,
        },
        include: detailInclude,
      });

      if (body.operationalStatus && body.operationalStatus !== current.operationalStatus) {
        await this.prisma.networkNodeStatusHistory.create({
          data: {
            networkNodeId: id,
            previousStatus: current.operationalStatus,
            nextStatus: body.operationalStatus,
            reason: 'Actualización de ficha',
            changedByUserId: actor.userId,
          },
        });
      }

      await this.audit(meta, actor, 'network_nodes.updated', row.id, row.companyId, { code: row.code });
      return presentNetworkNode(row, 'detail');
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un nodo con ese código en la empresa.');
    }
  }

  async changeStatus(actor: ActorContext, id: string, body: NetworkNodeStatusDto, meta: RequestMeta) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage');
    if (current.operationalStatus === body.operationalStatus) {
      return presentNetworkNode(current, 'detail');
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.networkNode.update({
        where: { id },
        data: {
          operationalStatus: body.operationalStatus,
          isActive: body.operationalStatus !== 'INACTIVE',
          updatedByUserId: actor.userId,
        },
        include: detailInclude,
      });
      await tx.networkNodeStatusHistory.create({
        data: {
          networkNodeId: id,
          previousStatus: current.operationalStatus,
          nextStatus: body.operationalStatus,
          reason: body.reason?.trim() || null,
          changedByUserId: actor.userId,
        },
      });
      return updated;
    });
    await this.audit(meta, actor, 'network_nodes.status_changed', id, current.companyId, {
      from: current.operationalStatus,
      to: body.operationalStatus,
      reason: body.reason ?? null,
    });
    return presentNetworkNode(row, 'detail');
  }

  async deleteNetworkNode(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage');
    await this.prisma.networkNode.update({
      where: { id },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId, isActive: false },
    });
    await this.audit(meta, actor, 'network_nodes.deleted', id, current.companyId, { soft: true });
    return { status: 'deleted' as const };
  }

  async savePrimaryPhoto(
    actor: ActorContext,
    id: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage');
    const mime = this.assertImage(file);
    const relative = path.posix.join('network-nodes', current.companyId, `${current.id}-primary${extFor(mime)}`);
    const absolute = this.nodeFile(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    if (current.primaryPhotoPath && current.primaryPhotoPath !== relative) {
      await rm(this.nodeFile(current.primaryPhotoPath), { force: true });
    }
    const row = await this.prisma.networkNode.update({
      where: { id },
      data: {
        primaryPhotoPath: relative,
        primaryPhotoFileName: safeName(file.originalName),
        primaryPhotoMimeType: mime,
        primaryPhotoSizeBytes: BigInt(file.buffer.length),
        updatedByUserId: actor.userId,
      },
      include: detailInclude,
    });
    await this.audit(meta, actor, 'network_nodes.primary_photo_updated', id, current.companyId, { mime });
    return presentNetworkNode(row, 'detail');
  }

  async addMedia(
    actor: ActorContext,
    id: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage', true);
    const mime = this.assertImage(file);
    const mediaId = randomUUID();
    const relative = path.posix.join('network-nodes', current.companyId, `${current.id}-${mediaId}${extFor(mime)}`);
    const absolute = this.nodeFile(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    const existingMedia = 'media' in current && Array.isArray(current.media) ? current.media.length : 0;
    const sortOrder = existingMedia + 1;
    await this.prisma.networkNodeMedia.create({
      data: {
        id: mediaId,
        networkNodeId: id,
        kind: 'ADDITIONAL',
        filePath: relative,
        fileName: safeName(file.originalName),
        mimeType: mime,
        sizeBytes: BigInt(file.buffer.length),
        sortOrder,
        uploadedByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'network_nodes.media_added', id, current.companyId, { mediaId });
    return this.getNetworkNode(actor, id);
  }

  async removeMedia(actor: ActorContext, id: string, mediaId: string, meta: RequestMeta) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.manage');
    const media = await this.prisma.networkNodeMedia.findFirst({ where: { id: mediaId, networkNodeId: id } });
    if (!media) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    await rm(this.nodeFile(media.filePath), { force: true });
    await this.prisma.networkNodeMedia.delete({ where: { id: mediaId } });
    await this.audit(meta, actor, 'network_nodes.media_removed', id, current.companyId, { mediaId });
    return this.getNetworkNode(actor, id);
  }

  async readPrimaryPhoto(actor: ActorContext, id: string) {
    const current = await this.nodeOrThrow(actor, id, 'network_nodes.records.view');
    if (!current.primaryPhotoPath) throw new AppError('NOT_FOUND', 'El nodo no tiene fotografía principal.', 404);
    const buffer = await readFile(this.nodeFile(current.primaryPhotoPath));
    return {
      buffer,
      mimeType: current.primaryPhotoMimeType || 'image/jpeg',
      fileName: current.primaryPhotoFileName || 'node.jpg',
    };
  }

  async readMedia(actor: ActorContext, id: string, mediaId: string) {
    await this.nodeOrThrow(actor, id, 'network_nodes.records.view');
    const media = await this.prisma.networkNodeMedia.findFirst({ where: { id: mediaId, networkNodeId: id } });
    if (!media) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    const buffer = await readFile(this.nodeFile(media.filePath));
    return { buffer, mimeType: media.mimeType, fileName: media.fileName };
  }

  private async nextCode(companyId: string) {
    const latest = await this.prisma.networkNode.findFirst({
      where: { companyId, code: { startsWith: 'NOD-' } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const match = latest?.code.match(/^NOD-(\d+)$/i);
    const next = match ? Number(match[1]) + 1 : 1;
    return `NOD-${String(next).padStart(3, '0')}`;
  }

  private async assertCustomer(actor: ActorContext, companyId: string, customerId?: string | null) {
    if (!customerId) return;
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, deletedAt: null } });
    if (!customer || customer.companyId !== companyId || !canAccessCompany(actor, customer.companyId)) {
      throw new AppError('INVALID_CUSTOMER', 'El cliente seleccionado no es válido para esta empresa.', 400);
    }
  }

  private async nodeOrThrow(actor: ActorContext, id: string, permission: string, withMedia = false) {
    const row = await this.prisma.networkNode.findFirst({
      where: { id, deletedAt: null },
      include: withMedia ? detailInclude : listInclude,
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El nodo no existe.', 404);
    }
    return row;
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los nodos de esta empresa.', 403);
    }
  }

  private normalizeCoords(latitude?: number | null, longitude?: number | null) {
    const hasLat = latitude !== null && latitude !== undefined;
    const hasLng = longitude !== null && longitude !== undefined;
    if (hasLat !== hasLng) {
      throw new AppError('INVALID_COORDINATES', 'Latitud y longitud deben informarse juntas o quedar pendientes.', 400);
    }
    if (!hasLat || !hasLng) return { latitude: null, longitude: null };
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new AppError('INVALID_COORDINATES', 'La latitud debe estar entre -90 y 90.', 400);
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new AppError('INVALID_COORDINATES', 'La longitud debe estar entre -180 y 180.', 400);
    }
    return { latitude, longitude };
  }

  private validateAgreementDates(start?: string | null, end?: string | null) {
    if (!start || !end) return;
    if (new Date(end) < new Date(start)) {
      throw new AppError('INVALID_DATES', 'La fecha de término no puede ser anterior al inicio del acuerdo.', 400);
    }
  }

  private nextMarkerColor(seed: string) {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return MARKER_PALETTE[hash % MARKER_PALETTE.length] ?? MARKER_PALETTE[0];
  }

  private assertImage(file: { buffer: Buffer; mimeType: string; originalName: string }) {
    if (file.buffer.length > NODE_IMAGE_LIMIT) {
      throw new AppError('INVALID_FILE', 'La imagen supera el máximo de 8 MB.', 400);
    }
    const detected = detectImage(file.buffer);
    if (!detected) throw new AppError('INVALID_FILE', 'Solo se admiten imágenes JPG, PNG o WEBP.', 400);
    return detected;
  }

  private nodeFile(relative: string): string {
    const root = path.resolve(this.config.values.companyFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) {
      throw new AppError('INVALID_FILE', 'El archivo no es válido.', 400);
    }
    return absolute;
  }

  private rethrowUnique(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('DUPLICATE_RECORD', message, 409);
    }
    throw error;
  }

  private async audit(
    meta: RequestMeta,
    actor: ActorContext,
    action: string,
    entityId: string | null,
    companyId: string | null,
    values: Prisma.InputJsonValue,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'network_node',
        entityId,
        companyId,
        userId: actor.userId,
        newValues: values,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

const listInclude = {
  company: { select: { id: true, legalName: true } },
  customer: { select: { id: true, displayName: true } },
} satisfies Prisma.NetworkNodeInclude;

const detailInclude = {
  ...listInclude,
  media: { orderBy: { sortOrder: 'asc' as const } },
  statusHistory: { orderBy: { createdAt: 'desc' as const }, take: 20 },
} satisfies Prisma.NetworkNodeInclude;

function decimalToNumber(value: Prisma.Decimal | null | undefined): number | null {
  if (value == null) return null;
  return Number(value);
}

function toDate(value?: string | null) {
  if (!value) return null;
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

function asStringArray(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String);
}

function normalizeConcepts(value?: string[]) {
  const allowed = new Set(['RENT', 'ENERGY', 'INTERNET', 'OTHER', 'Alquiler', 'Energía', 'Internet', 'Otros']);
  const map: Record<string, string> = {
    Alquiler: 'RENT',
    Energía: 'ENERGY',
    Energia: 'ENERGY',
    Internet: 'INTERNET',
    Otros: 'OTHER',
    RENT: 'RENT',
    ENERGY: 'ENERGY',
    INTERNET: 'INTERNET',
    OTHER: 'OTHER',
  };
  return (value ?? [])
    .map((item) => map[item] || (allowed.has(item) ? item : null))
    .filter((item): item is string => Boolean(item));
}

function deriveAgreementTexts(
  body: {
    paymentModality?: string | null;
    propertyCondition?: string | null;
    amount?: number | null;
    currency?: string | null;
    periodicity?: string | null;
  },
  concepts: string[],
) {
  const modalityLabel: Record<string, string> = {
    MONTH_END: 'pago a mes cumplido',
    ADVANCE: 'pago adelantado',
    AGREEMENT: 'según convenio',
    NA: 'no aplica',
  };
  const propertyLabel: Record<string, string> = {
    RENTED: 'Alquiler',
    OWNED: 'Propio',
    CEDED: 'Cedido',
    AGREEMENT: 'Convenio',
    OTHER: 'Otro',
  };
  const conceptLabel: Record<string, string> = {
    RENT: 'Alquiler',
    ENERGY: 'Energía',
    INTERNET: 'Internet',
    OTHER: 'Otros',
  };
  const coveredService = concepts.map((item) => conceptLabel[item] || item).join(', ') || null;
  const agreementCondition = [propertyLabel[body.propertyCondition || ''] || null, modalityLabel[body.paymentModality || ''] || null]
    .filter(Boolean)
    .join(' · ') || null;
  const currency = body.currency || 'PEN';
  const amount = body.amount != null ? `${currency === 'USD' ? 'US$' : 'S/'} ${Number(body.amount).toFixed(2)}` : null;
  const periodLabel: Record<string, string> = {
    MONTHLY: 'mensuales',
    ONE_TIME: 'pago único',
    SEMIANNUAL: 'semestrales',
    ANNUAL: 'anuales',
  };
  const economicCondition = amount
    ? `${amount}${body.periodicity ? ` ${periodLabel[body.periodicity] || body.periodicity}` : ''}`.trim()
    : null;
  return {
    coveredService,
    agreementCondition,
    economicCondition,
    paymentSummary: economicCondition,
  };
}

function presentNetworkNode(
  row: {
    id: string;
    companyId: string;
    code: string;
    name: string;
    nodeType: string;
    description: string | null;
    zoneLabel: string | null;
    department: string | null;
    province: string | null;
    district: string | null;
    locationReference: string | null;
    address: string | null;
    latitude: Prisma.Decimal | null;
    longitude: Prisma.Decimal | null;
    markerColor: string;
    operationalStatus: string;
    landlordKind: string | null;
    customerId: string | null;
    landlordName: string | null;
    landlordDocumentType: string | null;
    landlordDocumentNumber: string | null;
    landlordPhone: string | null;
    landlordEmail: string | null;
    propertyCondition: string | null;
    agreementCondition: string | null;
    paymentModality: string | null;
    amount: Prisma.Decimal | null;
    currency: string | null;
    periodicity: string | null;
    coveredConcepts: Prisma.JsonValue;
    coveredService: string | null;
    economicCondition: string | null;
    paymentSummary: string | null;
    agreementStartedOn: Date | null;
    agreementEndedOn: Date | null;
    agreementNotes: string | null;
    notes: string | null;
    primaryPhotoPath: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    company?: { id: string; legalName: string };
    customer?: { id: string; displayName: string } | null;
    media?: Array<{
      id: string;
      kind: string;
      fileName: string;
      mimeType: string;
      sizeBytes: bigint;
      sortOrder: number;
      createdAt: Date;
    }>;
  },
  mode: 'list' | 'detail',
) {
  const latitude = decimalToNumber(row.latitude);
  const longitude = decimalToNumber(row.longitude);
  const place = [row.district || row.zoneLabel, row.department || row.province].filter(Boolean).join(' · ');
  const base = {
    id: row.id,
    companyId: row.companyId,
    companyName: row.company?.legalName ?? null,
    code: row.code,
    name: row.name,
    nodeType: row.nodeType,
    nodeTypeLabel: nodeTypeLabel(row.nodeType),
    description: row.description,
    zoneLabel: row.zoneLabel,
    department: row.department,
    province: row.province,
    district: row.district,
    locationReference: row.locationReference,
    placeLabel: place || row.address || null,
    address: row.address,
    latitude,
    longitude,
    hasCoordinates: latitude !== null && longitude !== null,
    markerColor: row.markerColor,
    operationalStatus: row.operationalStatus,
    operationalStatusLabel: statusLabel(row.operationalStatus),
    landlordKind: row.landlordKind,
    customerId: row.customerId,
    customerName: row.customer?.displayName ?? null,
    landlordName: row.landlordName || row.customer?.displayName || null,
    landlordDocumentType: row.landlordDocumentType,
    landlordDocumentNumber: row.landlordDocumentNumber,
    landlordPhone: row.landlordPhone,
    landlordEmail: row.landlordEmail,
    propertyCondition: row.propertyCondition,
    agreementCondition: row.agreementCondition,
    paymentModality: row.paymentModality,
    amount: decimalToNumber(row.amount),
    currency: row.currency,
    periodicity: row.periodicity,
    coveredConcepts: asStringArray(row.coveredConcepts),
    coveredService: row.coveredService,
    economicCondition: row.economicCondition,
    paymentSummary: row.paymentSummary || row.economicCondition,
    agreementStartedOn: row.agreementStartedOn,
    agreementEndedOn: row.agreementEndedOn,
    agreementNotes: row.agreementNotes,
    notes: mode === 'detail' ? row.notes : undefined,
    hasPrimaryPhoto: Boolean(row.primaryPhotoPath),
    primaryPhotoUrl: row.primaryPhotoPath ? `/api/v1/network-nodes/${row.id}/photo` : null,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (mode === 'list') return base;
  return {
    ...base,
    media: (row.media ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      fileName: item.fileName,
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      sortOrder: item.sortOrder,
      url: `/api/v1/network-nodes/${row.id}/media/${item.id}`,
      createdAt: item.createdAt,
    })),
  };
}

function nodeTypeLabel(type: string) {
  if (type === 'PRIMARY') return 'Principal';
  if (type === 'ACCESS') return 'Acceso';
  return 'Distribución';
}

function statusLabel(status: string) {
  if (status === 'ACTIVE') return 'Operativo';
  if (status === 'WARNING') return 'Alerta';
  if (status === 'INACTIVE') return 'Inactivo';
  if (status === 'IMPLEMENTING') return 'En implementación';
  return status;
}

function extFor(mime: string) {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

function safeName(name: string) {
  return name.replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/gi, '_').slice(0, 180) || 'image.jpg';
}
