import mongoose from "mongoose";

let blacklist_token_schema = new mongoose.Schema({
    token: {
        type: String,
        unique: true,
        required: true
    },
    created_at: {
        type: Date,
        default: Date.now,
        expires: 86400 // 24h
    }
});

export default  mongoose.model("blacklistToken", blacklist_token_schema);