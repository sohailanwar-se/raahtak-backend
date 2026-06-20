import mongoose from 'mongoose';

const city_schema = new mongoose.Schema({
  name: String,
  country: String,
  region: String,
  population: Number
});

export default mongoose.model("City", city_schema);
