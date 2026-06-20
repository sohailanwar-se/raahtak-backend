import mongoose from "mongoose";
const serviceplan_schema = new mongoose.Schema(
    {
        title: {
            type: String,
            trim: true,
            maxlength: 100
        },
        description: {
            type: String,
            trim: true,
            maxlength: 2000
        },
        benefits: {
            type: [String],
            default: []
        },
        fee: {
            type: Number,
            default: 0
        },
    }, { timestamps: true }

);

const servicePlanModel = mongoose.model("ServicePlan", serviceplan_schema, "serviceplan");

export default servicePlanModel;