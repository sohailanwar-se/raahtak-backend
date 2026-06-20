import express from "express";
const app = express();
import indexRouter from "./src/routes/index.route.js";
import cookieParser from "cookie-parser";
import connect_db from "./config/db-config.js";
import createError from "http-errors";
import body_parser from "body-parser";
import logger from "morgan";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
import payment_controller from './src/controllers/paymentController/payment.controller.js';
app.post(
  '/api/payment/stripe-webhook',
express.raw({ type: "application/json" }),
  payment_controller.stripeWebhook
);
app.use(logger("dev"));
app.use(express.json());
// app.use(cors())
app.use(
    cors({
        origin: ["https://www.raahtak.com"],
        
        methods: ["GET", "PUT", "POST", "DELETE", "PATCH", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
        credentials: true,
    })
);
connect_db(); 
app.use(cookieParser());
app.use(body_parser.json());
app.use(express.urlencoded({
    extended: false
}));
app.use('/public', express.static('public'));


app.use("/", indexRouter);

// catch 404 and forward to error handler
app.use(function(req, res, next) {
    next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
    // set locals, only providing error in development
    res.locals.message = err.message;
    res.locals.error = req.app.get("env") === "development" ? err : {};

    // render the error page
    res.status(err.status || 500);
    res.json({
        err: err,
    });
});

export default app;
