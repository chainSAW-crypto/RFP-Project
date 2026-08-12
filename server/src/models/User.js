const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['reviewer', 'approver', 'admin'], default: 'reviewer' }
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);
