import { Budget } from "@domain/budgets/entities/budget.entity";
import { BudgetStatus } from "@domain/budgets/enums/budget-status.enum";
import { IBudgetRepository } from "@domain/budgets/repositories/i-budget-repository";
import { IBudgetLineRepository } from "@domain/budgets/repositories/i-budget-line-repository";
import { IBudgetRelationRepository } from "@domain/budgets/repositories/i-budget-relation-repository";
import { Result } from "@shared/result";
import { ApproveBudgetUseCase } from "./approve-budget.usecase";

describe("ApproveBudgetUseCase", () => {
  let repository: jest.Mocked<IBudgetRepository>;
  let useCase: ApproveBudgetUseCase;

  beforeEach(() => {
    repository = {
      create: jest.fn().mockImplementation((budget: Budget) => {
        budget.id = `copia-${budget.status}`;
        return Promise.resolve(Result.success(budget));
      }),
      update: jest.fn(),
      updateAudit: jest.fn(),
      delete: jest.fn(),
      getById: jest.fn(),
      getByIdForRead: jest.fn(),
      getByIdWithLines: jest.fn(),
      getMaxVersionByRootId: jest.fn().mockResolvedValue(Result.success(5)),
      hasChildren: jest.fn(),
      getAll: jest.fn(),
    };

    const lines: jest.Mocked<IBudgetLineRepository> = {
      create: jest.fn(),
      createMany: jest.fn().mockResolvedValue(Result.success([])),
      bulkSave: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      getById: jest.fn(),
      getAllByBudgetId: jest.fn().mockResolvedValue(Result.success([])),
    };

    const relations: jest.Mocked<IBudgetRelationRepository> = {
      createCustomerFolder: jest.fn(),
      createFolderBudget: jest.fn().mockResolvedValue(Result.success()),
      replaceCustomerFolder: jest.fn(),
      replaceFolderBudget: jest.fn(),
      getCustomerIdByFolderId: jest.fn(),
      getFolderIdByBudgetId: jest.fn(),
    };

    useCase = new ApproveBudgetUseCase(repository, lines, relations);
  });

  function givenBudget(version: number, status: BudgetStatus) {
    const budget = Budget.create({
      name: "Orçamento de teste",
      customerId: "cliente",
      folderId: "pasta",
      taxNf: 1.1,
      createdBy: "teste",
      version,
      status,
      parentId: version > 0 ? "raiz" : null,
    }).getValue();

    budget.id = "orcamento-alvo";
    repository.getById.mockResolvedValue(Result.success(budget));

    return budget;
  }

  it.each([0, 1, 2, 3])(
    "preserva v%i em Aprovados e Produção mesmo existindo v5",
    async (version) => {
      const original = givenBudget(version, BudgetStatus.CONCORRENCIA);

      const result = await useCase.execute({
        id: original.id,
        updatedBy: "aprovador",
      });

      expect(result.isSuccess()).toBe(true);
      expect(
        result.getValue().map(({ version, status, parentId }) => ({
          version,
          status,
          parentId,
        })),
      ).toEqual([
        {
          version,
          status: BudgetStatus.APROVADO_CONCORRENCIA,
          parentId: original.parentId ?? original.id,
        },
        {
          version,
          status: BudgetStatus.PRODUCAO,
          parentId: original.parentId ?? original.id,
        },
      ]);
      expect(repository.create).toHaveBeenCalledTimes(2);
      expect(repository.update).not.toHaveBeenCalled();
      expect(original.version).toBe(version);
    },
  );

  it("mantém a versão ao aprovar um orçamento de Produção", async () => {
    const original = givenBudget(3, BudgetStatus.PRODUCAO);

    const result = await useCase.execute({
      id: original.id,
      updatedBy: "aprovador",
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue()).toHaveLength(1);
    expect(result.getValue()[0]).toMatchObject({
      version: 3,
      status: BudgetStatus.APROVADO_PRODUCAO,
    });
    expect(repository.create).toHaveBeenCalledTimes(1);
  });
});
