import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProducts1795906800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE products (
        id uuid PRIMARY KEY,
        name varchar(150) NOT NULL,
        description text,
        category varchar(20) NOT NULL
          CONSTRAINT chk_products_category CHECK (category IN ('DRINK','CAKE','SNACK')),
        selling_price bigint NOT NULL
          CONSTRAINT chk_products_selling_price CHECK (selling_price BETWEEN 1 AND 9007199254740991),
        image_url text,
        status varchar(20) NOT NULL DEFAULT 'AVAILABLE'
          CONSTRAINT chk_products_status CHECK (status IN ('AVAILABLE','UNAVAILABLE')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      'CREATE INDEX idx_products_category ON products(category)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Explicit rollback is destructive and requires separate operator approval.
    await queryRunner.query('DROP TABLE products');
  }
}
