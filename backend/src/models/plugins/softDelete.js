/**
 * Soft-delete plugin.
 * Adds isDeleted / deletedAt / deletedBy and hides deleted documents from normal queries.
 * To include deleted documents: Model.find(filter).setOptions({ withDeleted: true })
 * Note: aggregate() pipelines are NOT filtered automatically — add { isDeleted: { $ne: true } } yourself.
 */
import mongoose from 'mongoose';

export function softDeletePlugin(schema) {
  schema.add({
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  });

  const queryHooks = [
    'find',
    'findOne',
    'countDocuments',
    'findOneAndUpdate',
    'updateMany',
    'updateOne',
  ];

  schema.pre(queryHooks, function excludeDeleted() {
    if (this.getOptions().withDeleted) return;
    const filter = this.getFilter();
    if (filter.isDeleted === undefined) this.where({ isDeleted: { $ne: true } });
  });

  schema.methods.softDelete = function softDelete(userId = null) {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deletedBy = userId;
    return this.save();
  };

  schema.methods.restore = function restore() {
    this.isDeleted = false;
    this.deletedAt = null;
    this.deletedBy = null;
    return this.save();
  };
}
