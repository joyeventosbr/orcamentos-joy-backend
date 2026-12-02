import { Budget } from "@domain/budgets/entities/budget.entity";
import { IBudgetRepository } from "@domain/budgets/repositories/i-budget-repository";
import { Result } from "@shared/result";
import { DeleteBudgetUseCase } from "./delete-budget.usecase";

describe("DeleteBudgetUseCase", () => {
  let repository: jest.Mocked<IBudgetRepository>;
  let useCase: DeleteBudgetUseCase;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      update: jest.fn(),
      updateAudit: jest.fn(),
      delete: jest.fn().mockResolvedValue(Result.success()),
      getById: jest.fn(),
      getByIdForRead: jest.fn(),
      getByIdWithLines: jest.fn(),
      getMaxVersionByRootId: jest.fn(),
      hasChildren: jest.fn().mockResolvedValue(Result.success(false)),
      getAll: jest.fn(),
    };
    useCase = new DeleteBudgetUseCase(repository);
  });

  function givenBudget(version: number, parentId: string | null = null) {
    const budget = Budget.create({
      name: "Orçamento de teste",
      customerId: "cliente",
      folderId: "pasta",
      taxNf: 1.1,
      createdBy: "teste",
      version,
      parentId,
    }).getValue();

    budget.id = "orcamento-alvo";
    repository.getById.mockResolvedValue(Result.success(budget));
  }

  it.each([0, 1, 2, 3])("exclui cópia independente v%i sem alterar o original", async (version) => {
    givenBudget(version);

    const result = await useCase.execute({ id: "orcamento-alvo" });

    expect(result.isSuccess()).toBe(true);
    expect(repository.hasChildren).toHaveBeenCalledWith("orcamento-alvo");
    expect(repository.delete).toHaveBeenCalledTimes(1);
    expect(repository.delete).toHaveBeenCalledWith("orcamento-alvo");
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("preserva orçamento com versões vinculadas", async () => {
    givenBudget(0);
    repository.hasChildren.mockResolvedValue(Result.success(true));

    expect((await useCase.execute({ id: "orcamento-alvo" })).isFailure()).toBe(true);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it("preserva versões vinculadas ao fluxo de aprovação", async () => {
    givenBudget(2, "original");

    expect((await useCase.execute({ id: "orcamento-alvo" })).isFailure()).toBe(true);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it("não exclui quando a consulta de dependentes falha", async () => {
    givenBudget(3);
    repository.hasChildren.mockResolvedValue(Result.failure("Falha de consulta"));

    expect((await useCase.execute({ id: "orcamento-alvo" })).getError()).toBe("Falha de consulta");
    expect(repository.delete).not.toHaveBeenCalled();
  });
});
