import  paymentMethodService from '../../services/payment_method.service.js';

 const createPaymentMethod = async (req, res) => {
  try {
    const user_id = req.user.id
    const paymentMethod = await paymentMethodService.createPaymentMethod(req.body,user_id);
    res.status(201).json({
      success: true,
      message: 'Payment method created successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
      error: error.name === 'ValidationError' ? error.errors : null
    });
  }
};

 const getAllPaymentMethods = async (req, res) => {
  try {
    const filters = {
      type: req.query.type,
      is_default: req.query.is_default === 'true' ? true : req.query.is_default === 'false' ? false : undefined,
      is_verified: req.query.is_verified === 'true' ? true : req.query.is_verified === 'false' ? false : undefined
    };
    
    const paymentMethods = await paymentMethodService.getAllPaymentMethods(filters);
    res.status(200).json({
      success: true,
      message: 'Payment methods retrieved successfully',
      count: paymentMethods.length,
      data: paymentMethods
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};



const getAllPaymentMethodsByUser = async (req, res) => {
  try {
    const user_id = req.user.id; // from auth middleware

    const paymentMethods = await paymentMethodService.getAllPaymentMethodsByUser(user_id);

    res.status(200).json({
      success: true,
      message: 'Payment methods retrieved successfully',
      count: paymentMethods.length,
      data: paymentMethods
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
 const getPaymentMethodById = async (req, res) => {
  try {
    const paymentMethod = await paymentMethodService.getPaymentMethodById(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Payment method retrieved successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(error.message === 'Payment method not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

 const updatePaymentMethod = async (req, res) => {
  try {
    const paymentMethod = await paymentMethodService.updatePaymentMethod(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Payment method updated successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(error.message === 'Payment method not found' ? 404 : 400).json({
      success: false,
      message: error.message,
      error: error.name === 'ValidationError' ? error.errors : null
    });
  }
};

 const deletePaymentMethod = async (req, res) => {
  try {
    const paymentMethod = await paymentMethodService.deletePaymentMethod(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Payment method deleted successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(error.message === 'Payment method not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

 const setDefaultPaymentMethod = async (req, res) => {
  try {
    const paymentMethod = await paymentMethodService.setDefaultPaymentMethod(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Payment method set as default successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(error.message === 'Payment method not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

 const verifyPaymentMethod = async (req, res) => {
  try {
    const paymentMethod = await paymentMethodService.verifyPaymentMethod(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Payment method verified successfully',
      data: paymentMethod
    });
  } catch (error) {
    res.status(error.message === 'Payment method not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

export default {
 getAllPaymentMethodsByUser,   createPaymentMethod,getAllPaymentMethods,getPaymentMethodById,updatePaymentMethod,setDefaultPaymentMethod,deletePaymentMethod,verifyPaymentMethod
}