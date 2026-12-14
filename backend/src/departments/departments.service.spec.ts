import { DepartmentsService } from './departments.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Department hierarchy', () => {
  const department = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  };
  const service = new DepartmentsService({
    department,
    $transaction: (run: (tx: { department: typeof department }) => unknown) =>
      run({ department }),
  } as unknown as PrismaService);
  beforeEach(() => jest.resetAllMocks());

  it('returns a hierarchy deeper than four levels', async () => {
    department.findMany.mockResolvedValue(
      Array.from({ length: 6 }, (_, i) => ({
        id: String(i),
        parentId: i ? String(i - 1) : null,
        organizationId: 'org',
      })),
    );
    const roots = await service.findTree();
    let node = roots[0];
    for (let i = 1; i < 6; i++) node = node.children[0];
    expect(node.id).toBe('5');
  });

  it('rejects a parent from another organization', async () => {
    department.findUnique.mockResolvedValue({
      organizationId: 'other',
      parentId: null,
    });
    await expect(
      service.create({
        name: 'Child',
        organizationId: 'org',
        parentId: 'parent',
      }),
    ).rejects.toThrow('одной организации');
    expect(department.create).not.toHaveBeenCalled();
  });
  it('rejects a descendant as a new parent', async () => {
    department.findUnique.mockResolvedValueOnce({
      organizationId: 'org',
      parentId: null,
      children: [],
    });
    department.findUnique.mockResolvedValueOnce({
      organizationId: 'org',
      parentId: 'self',
    });
    await expect(service.update('self', { parentId: 'child' })).rejects.toThrow(
      'цикл',
    );
    expect(department.update).not.toHaveBeenCalled();
  });
  it('allows detaching a child from its parent', async () => {
    department.findUnique.mockResolvedValue({
      organizationId: 'org',
      parentId: 'parent',
      children: [],
    });
    await service.update('child', { parentId: null });
    expect(department.update).toHaveBeenCalledWith({
      where: { id: 'child' },
      data: { parentId: null },
    });
  });

  it('moves all descendants and reparents only the selected department', async () => {
    department.findUnique
      .mockResolvedValueOnce({ organizationId: 'old', parentId: 'old-parent' })
      .mockResolvedValueOnce({ organizationId: 'new', parentId: null });
    department.findMany.mockResolvedValue([
      { id: 'child', parentId: 'moving' },
      { id: 'grandchild', parentId: 'child' },
      { id: 'unrelated', parentId: 'old-parent' },
    ]);
    await service.update('moving', {
      organizationId: 'new',
      parentId: 'new-parent',
    });
    expect(department.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['child', 'grandchild'] } },
      data: { organizationId: 'new' },
    });
    expect(department.update).toHaveBeenCalledWith({
      where: { id: 'moving' },
      data: { organizationId: 'new', parentId: 'new-parent' },
    });
  });
});
