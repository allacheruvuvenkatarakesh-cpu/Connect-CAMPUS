/**
 * Makes a log collection append-only at the application layer:
 * existing documents cannot be modified or deleted through Mongoose.
 * (For stronger guarantees in production, also restrict the DB user's privileges.)
 */
export function makeAppendOnly(schema) {
  const blocked = [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'findOneAndReplace',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ];
  schema.pre(blocked, function blockMutation() {
    if (this.getOptions?.().allowLogMaintenance) return; // explicit escape hatch for retention jobs
    throw new Error(`${this.model?.modelName || 'Log'} records are append-only`);
  });
  schema.pre('save', function blockResave() {
    if (!this.isNew) throw new Error(`${this.constructor.modelName} records are append-only`);
  });
}
