// middlewares/validate.js
import { validationResult } from 'express-validator'

export const handleValidation = (req, res, next) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) return next();

    // return first message, plus full details if you want
    return res.status(400).json({
        message: errors.array()[0].msg,
        errors: errors.array(),
    });
};
