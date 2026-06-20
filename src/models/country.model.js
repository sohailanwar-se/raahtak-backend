import mongoose from "mongoose";

const country_schema = new mongoose.Schema({
  capital: { type: String },  // could be ref to a Cities collection
  code: { type: String, required: true },
  code2: { type: String },
  continent: { type: String },
  gnp: { type: String },
  gnp_old: { type: String },
  government_form: { type: String },
  head_of_state: { type: String },
  indep_year: { type: Number, default: null },
  life_expectancy: { type: String },
  local_name: { type: String },
  name: { type: String, required: true },
  population: { type: String },
  region: { type: String },
  surface_area: { type: String }
}, {
  timestamps: true
});

const Country = mongoose.model("Country", country_schema);
export default Country;
