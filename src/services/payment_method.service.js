import PaymentMethod from '../models/payment_method.model.js';

 const createPaymentMethod = async (data,user_id) => {
  try {
    // If this is being set as default, unset all other defaults first
    if (data.is_default) {
      await PaymentMethod.updateMany({}, { is_default: false });
    }
     data.user_id= user_id;
    const paymentMethod = new PaymentMethod({
      ...data,
      updatedAt: Date.now()
    });
    
    return await paymentMethod.save();
  } catch (error) {
    throw error;
  }
};
const getAllPaymentMethodsByUser = async (user_id) => {
  try {
    // Example Sequelize query
   const paymentMethods = await PaymentMethod.find({
  user_id: user_id,
}).sort({ createdAt: -1 });

    return paymentMethods;
  } catch (error) {
    throw new Error(error.message);
  }
};
 const getAllPaymentMethods = async (filters = {}) => {
  try {
    const query = {};
    
    // Add filters if provided
    if (filters.type) query.type = filters.type;
    if (filters.is_default !== undefined) query.is_default = filters.is_default;
    if (filters.is_verified !== undefined) query.is_verified = filters.is_verified;
    
    return await PaymentMethod.find(query).sort({ createdAt: -1 });
  } catch (error) {
    throw error;
  }
};

 const getPaymentMethodById = async (id) => {
  try {
    const paymentMethod = await PaymentMethod.findById(id);
    if (!paymentMethod) {
      throw new Error('Payment method not found');
    }
    return paymentMethod;
  } catch (error) {
    throw error;
  }
};

 const updatePaymentMethod = async (id, data) => {
  try {
    // If this is being set as default, unset all other defaults first
    if (data.is_default) {
      await PaymentMethod.updateMany({ _id: { $ne: id } }, { is_default: false });
    }
    
    const paymentMethod = await PaymentMethod.findByIdAndUpdate(
      id,
      { ...data, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );
    
    if (!paymentMethod) {
      throw new Error('Payment method not found');
    }
    
    return paymentMethod;
  } catch (error) {
    throw error;
  }
};

 const deletePaymentMethod = async (id) => {
  try {
    // First, find the payment method to check if it's default
    const paymentMethod = await PaymentMethod.findById(id);
    
    if (!paymentMethod) {
      throw new Error('Payment method not found');
    }
    
    // Check if it's a default payment method
    if (paymentMethod.is_default === true) {
      throw new Error('Cannot delete default payment method. Please set another payment method as default first, then try deleting this one.');
    }
    
    // If not default, proceed with deletion
    const deletedPaymentMethod = await PaymentMethod.findByIdAndDelete(id);
    
    return deletedPaymentMethod;
  } catch (error) {
    throw error;
  }
};

const setDefaultPaymentMethod = async (id) => {
  try {
    // First, find the payment method to get the user_id
    const paymentMethod = await PaymentMethod.findById(id);
    
    if (!paymentMethod) {
      throw new Error('Payment method not found');
    }
    
    const userId = paymentMethod.user_id;
    
    // Unset all defaults for this specific user first
    await PaymentMethod.updateMany(
      { user_id: userId }, 
      { is_default: false, updatedAt: Date.now() }
    );
    
    // Set the specified payment method as default
    const updatedPaymentMethod = await PaymentMethod.findByIdAndUpdate(
      id,
      { is_default: true, updatedAt: Date.now() },
      { new: true }
    );
    
    return updatedPaymentMethod;
  } catch (error) {
    throw error;
  }
};
 const verifyPaymentMethod = async (id) => {
  try {
    const paymentMethod = await PaymentMethod.findByIdAndUpdate(
      id,
      { is_verified: true, updatedAt: Date.now() },
      { new: true }
    );
    
    if (!paymentMethod) {
      throw new Error('Payment method not found');
    }
    
    return paymentMethod;
  } catch (error) {
    throw error;
  }
};

export default {
getAllPaymentMethodsByUser,  createPaymentMethod,getAllPaymentMethods,getPaymentMethodById,updatePaymentMethod,verifyPaymentMethod,deletePaymentMethod,setDefaultPaymentMethod

}