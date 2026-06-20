// profitDistributionSchema.js
import mongoose from "mongoose";

const profit_distribution_schema = new mongoose.Schema({
  // Platform fees
  platformFeeFromGuest: {
    type: Number,
    default: 5, // 5% fee from guest (already handled in frontend pricing)
    min: 0,
    max: 100,
    description: "Percentage fee charged to guest (included in guest_price)"
  },
  platformFeeFromHost: {
    type: Number,
    default: 3, // 3% fee deducted from host's base_price
    min: 0,
    max: 100,
    description: "Percentage fee deducted from host's share"
  },
  
  // Commission rates
  localPartnerCommission: {
    type: Number,
    default: 10, // 10% commission for local partner management
    min: 0,
    max: 100,
    description: "Percentage commission for local partner (from remaining amount after platform fees)"
  },
  rahtakCommission: {
    type: Number,
    default: 15, // 15% commission for RaahTak management
    min: 0,
    max: 100,
    description: "Percentage commission for RaahTak management (from remaining amount after platform fees)"
  },

  // Configuration metadata
  configName: {
    type: String,
    default: "Default Configuration",
    description: "Name/description of this configuration"
  },
  isActive: {
    type: Boolean,
    default: true,
    description: "Whether this configuration is currently active"
  },
  
  // Who created/modified this config
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    description: "Admin user who created this configuration"
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    description: "Admin user who last updated this configuration"
  }
}, {
  timestamps: true
});


const ProfitDistribution = mongoose.model("ProfitDistribution", profit_distribution_schema);
export default ProfitDistribution;