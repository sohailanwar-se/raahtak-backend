import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config(); // Load .env variables

const MONGO_URI = process.env.MONGO_URI;

const connect_db = async () => {
  try {
    const connection_string = `${MONGO_URI}`;
    
    let connection_instance = await mongoose.connect(connection_string, {
      // useNewUrlParser: true,
      // useUnifiedTopology: true,
    });
    
    console.log(
      `==> Connected to MongoDB !! DB Host: [${connection_instance.connection.host}]`
    );
  } catch (error) {
    console.log("MONGODB connection Error:", error);
    process.exit(1);
  }
};

export default connect_db;
