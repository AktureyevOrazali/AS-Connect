import { api } from './axios';

export interface UploadResponse {
  originalName: string;
  fileName: string;
  path: string;
  mimeType: string;
  size: number;
}

export const uploadApi = {
  upload: (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<UploadResponse>('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  },
};
