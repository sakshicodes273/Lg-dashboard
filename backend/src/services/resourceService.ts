import type { Connection } from 'mongoose'
import {
  getManagedResourceModel,
  type ManagedResourceDocument,
  type ManagedResourceRecord,
} from '../models/ManagedResource.js'

export type CreateManagedResourceInput = Pick<
  ManagedResourceRecord,
  'organizationId' | 'name' | 'resourceType' | 'description'
> & Partial<Pick<ManagedResourceRecord, 'status'>>

export type UpdateManagedResourceInput = Partial<
  Pick<ManagedResourceRecord, 'name' | 'resourceType' | 'description' | 'status'>
>

export async function listManagedResources(
  connection: Connection,
  organizationId: string,
): Promise<ManagedResourceDocument[]> {
  return getManagedResourceModel(connection)
    .find({ organizationId })
    .sort({ createdAt: -1, _id: 1 })
    .exec()
}

export async function createManagedResource(
  connection: Connection,
  input: CreateManagedResourceInput,
): Promise<ManagedResourceDocument> {
  return getManagedResourceModel(connection).create(input)
}

export async function updateManagedResource(
  connection: Connection,
  organizationId: string,
  resourceId: string,
  input: UpdateManagedResourceInput,
): Promise<ManagedResourceDocument | null> {
  return getManagedResourceModel(connection).findOneAndUpdate(
    { _id: resourceId, organizationId },
    { $set: input },
    { new: true, runValidators: true },
  ).exec()
}

export async function deleteManagedResource(
  connection: Connection,
  organizationId: string,
  resourceId: string,
): Promise<ManagedResourceDocument | null> {
  return getManagedResourceModel(connection)
    .findOneAndDelete({ _id: resourceId, organizationId })
    .exec()
}
