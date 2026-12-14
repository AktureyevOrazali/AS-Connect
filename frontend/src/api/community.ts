import { api } from './axios';
import type { User, UserRole } from '../types';

export type CommunityChannelType = 'GLOBAL' | 'BRANCH' | 'CHAT';

export type CommunityMessageType = 'TEXT' | 'STICKER' | 'GIF' | 'VOICE' | 'FILE';

export interface CommunityChannel {
  id: string;
  name: string;
  icon?: string | null;
  type: CommunityChannelType;
  branchCode?: string | null;
  allowedRoles: UserRole[];
  isNews: boolean;
  memberIds: string[];
  members: { id: string; name: string }[];
  publisherIds: string[];
  createdById?: string | null;
  canPublish: boolean;
  messages: { id: string; authorId: string; text?: string | null; type: CommunityMessageType; createdAt: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface CommunityReaction {
  id: string;
  messageId: string;
  userId: string;
  user: Pick<User, 'id' | 'name'>;
  emoji: string;
  createdAt: string;
}

export interface CommunityAttachment {
  id: string;
  messageId: string;
  originalName: string;
  fileName: string;
  path: string;
  mimeType?: string | null;
  size?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityMessage {
  id: string;
  channelId: string;
  authorId: string;
  author: Pick<User, 'id' | 'name' | 'personId'> & { role?: UserRole };
  type: CommunityMessageType;
  text?: string | null;
  contentUrl?: string | null;
  duration?: number | null;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  createdAt: string;
  updatedAt: string;
  reactions: CommunityReaction[];
  attachments: CommunityAttachment[];
  parentId?: string | null;
  _count: { replies: number };
}

export interface CreateChannelDto {
  name: string;
  icon?: string;
  type: CommunityChannelType;
  branchCode?: string;
  allowedRoles?: UserRole[];
  memberIds?: string[];
}

export interface CommunityContact {
  id: string;
  name: string;
  personId?: string | null;
  organization?: { id: string; name: string } | null;
}

export interface CreateAttachmentDto {
  originalName: string;
  fileName: string;
  path: string;
  mimeType?: string;
  size?: number;
}

export interface CreateMessageDto {
  type: CommunityMessageType;
  text?: string;
  parentId?: string;
  contentUrl?: string;
  duration?: number;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  attachments?: CreateAttachmentDto[];
}

export interface UploadResult {
  originalName: string;
  fileName: string;
  path: string;
  mimeType: string;
  size: number;
}

export interface CommunityNewcomer {
  id: string;
  name: string;
  personId: string;
  createdAt: string;
  position: string | null;
  department: string | null;
}

export const communityApi = {
  employeeEvents: () => api.get<{ welcome: boolean; birthday: string | null }>('/community/employee-events').then(res => res.data),
  acknowledgeWelcome: () => api.post('/community/employee-events/welcome/seen'),
  acknowledgeBirthday: (day: string) => api.post(`/community/employee-events/birthday/${day}/seen`),
  newcomers: () => api.get<CommunityNewcomer[]>('/community/newcomers').then(res => res.data),
  getChannels: () => api.get<CommunityChannel[]>('/community/channels').then((res) => res.data),

  createChannel: (dto: CreateChannelDto) =>
    api.post<CommunityChannel>('/community/channels', dto).then((res) => res.data),

  deleteChannel: (id: string) =>
    api.delete<{ id: string; deleted: boolean }>(`/community/channels/${id}`).then((res) => res.data),

  getMessages: (channelId: string, before?: string) =>
    api.get<CommunityMessage[]>(`/community/channels/${channelId}/messages`, { params: { before } }).then((res) => res.data),

  getComments: (messageId: string) =>
    api.get<CommunityMessage[]>(`/community/messages/${messageId}/comments`).then((res) => res.data),

  directory: () => api.get<(Pick<User, 'id' | 'name' | 'role'> & { personId?: string | null; organization?: { id: string; name: string } | null })[]>('/community/directory').then((res) => res.data),
  chatContacts: () => api.get<CommunityContact[]>('/community/chat-contacts').then(res => res.data),

  updatePublishers: (id: string, publisherIds: string[]) =>
    api.patch<CommunityChannel>(`/community/channels/${id}/publishers`, { publisherIds }).then((res) => res.data),

  media: (path: string, signal?: AbortSignal) =>
    api.get<Blob>(`/community/media/${path.split('/').pop()}`, { responseType: 'blob', signal }).then((res) => res.data),

  sendMessage: (channelId: string, dto: CreateMessageDto) =>
    api.post<CommunityMessage>(`/community/channels/${channelId}/messages`, dto).then((res) => res.data),

  deleteMessage: (id: string) =>
    api.delete<{ id: string; deleted: boolean }>(`/community/messages/${id}`).then((res) => res.data),

  toggleReaction: (messageId: string, emoji: string) =>
    api.post<CommunityReaction[]>(`/community/messages/${messageId}/reactions`, { emoji }).then((res) => res.data),

  uploadFile: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<UploadResult>('/community/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  },
};
