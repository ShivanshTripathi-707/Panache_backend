/**
 * utils/archive.js
 * Soft delete: copy the document into an archive collection, then remove it from the live one.
 * Returns false when the document does not exist.
 */
export default async (Model, ArchiveModel, id, extra = {}, filter = {}) => {
  const doc = await Model.findOne({ _id: id, ...filter }).lean();
  if (!doc) return false;

  const { _id, ...rest } = doc;
  await ArchiveModel.create({ ...rest, originalId: _id, ...extra });
  await Model.deleteOne({ _id });
  return true;
};
