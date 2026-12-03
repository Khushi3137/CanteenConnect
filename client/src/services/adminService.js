import api from './api';

export const adminService = {
  getDashboardStats: async (params = {}) => {
    const response = await api.get('/admin/dashboard', { params });
    return response.data;
  },

  getAllOrders: async (params = {}) => {
    const response = await api.get('/admin/orders', { params });
    return response.data;
  },

  updateOrderStatus: async (id, status, notes = '') => {
    const response = await api.put(`/admin/orders/${id}/status`, {
      status,
      notes,
    });
    return response.data;
  },

  updateOrderPaymentStatus: async (id, paymentStatus = 'Paid') => {
    const response = await api.put(`/admin/orders/${id}/payment`, {
      paymentStatus,
    });
    return response.data;
  },
};
