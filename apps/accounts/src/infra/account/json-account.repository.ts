import { readFile } from 'node:fs/promises';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Account, UserType } from '../../domain/account.js';
import { accountTypeByCode, normalizeAccountAttributes } from '../../domain/account-type.js';
import { AccountRepository } from '../../domain/outbound-ports.js';

type SeedAccount = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  cpf: string;
  type: UserType;
  createdAt: string | Date;
  [attribute: string]: unknown;
};

@Injectable()
export class JsonAccountRepository implements AccountRepository, OnModuleInit {
  private inMemoryDb: Account[] = [];
  private filePath = './database/seed.json';

  async onModuleInit(): Promise<void> {
    this.inMemoryDb = await this.readAccounts();
  }

  private async readAccounts(): Promise<Account[]> {
    try {
      const content = await readFile(this.filePath, 'utf-8');
      const rows = JSON.parse(content) as SeedAccount[];

      return rows.map((row) => {
        const definition = accountTypeByCode(row.type);

        return new Account(
          row.id,
          row.name,
          row.email,
          row.passwordHash,
          row.cpf,
          row.type,
          normalizeAccountAttributes(definition, row),
          row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
        );
      });
    } catch (err: any) {
      if (err.code === 'ENOENT') return []; // arquivo ainda não existe
      throw err;
    }
  }

  async findByEmail(email: string): Promise<Account | undefined> {
    return this.inMemoryDb.find((account) => account.email.toLowerCase() === email.toLowerCase());
  }

  async findByCpf(cpf: string): Promise<Account | undefined> {
    const normalize = (value: string) => value.replace(/\D/g, '');
    return this.inMemoryDb.find((account) => normalize(account.cpf) === normalize(cpf));
  }

  async findById(id: string): Promise<Account | undefined> {
    return this.inMemoryDb.find((account) => account.id === id);
  }

  async create(account: Account): Promise<Account> {
    this.inMemoryDb.push(account);
    return account;
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    const index = this.inMemoryDb.findIndex((account) => account.id === id);
    if (index === -1) return;

    const account = this.inMemoryDb[index];
    this.inMemoryDb[index] = new Account(
      account.id,
      account.name,
      account.email,
      passwordHash,
      account.cpf,
      account.type,
      account.attributes,
      account.createdAt,
    );
  }
}
