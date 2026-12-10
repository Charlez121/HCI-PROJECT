-- URBN database. The server runs this file on start, so tables are created automatically.
-- You can also run it yourself in MySQL Workbench.

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  first_name    VARCHAR(60)  NOT NULL,
  last_name     VARCHAR(60)  NOT NULL,
  phone         VARCHAR(20)  NOT NULL DEFAULT '',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Columns added after the first version are also added to existing tables by upgradeTables() in db.js.
CREATE TABLE IF NOT EXISTS products (
  id            INT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  category      ENUM('tops', 'bottoms', 'outerwear') NOT NULL,
  price         DECIMAL(10, 2) NOT NULL,
  description   VARCHAR(500) NOT NULL DEFAULT '',
  -- When the photo was last uploaded on the admin page (in milliseconds), or NULL for the photo in
  -- frontend/assets. It is part of the photo's address, so a new photo never shows as the old one.
  photo_version BIGINT NULL,
  archived      BOOLEAN  NOT NULL DEFAULT FALSE,
  archived_at   DATETIME NULL
);

-- Photos uploaded on the admin page. Only the photo address (GET /api/product-images/:id) reads them.
CREATE TABLE IF NOT EXISTS product_images (
  product_id INT PRIMARY KEY,
  mime       VARCHAR(30) NOT NULL,
  data       MEDIUMBLOB  NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Stock is kept per size; a product's total stock is the sum of its rows.
CREATE TABLE IF NOT EXISTS product_sizes (
  product_id INT NOT NULL,
  size       VARCHAR(5) NOT NULL,
  stock      INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  PRIMARY KEY (product_id, size),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id               CHAR(6) PRIMARY KEY,
  user_id          INT NULL,
  email            VARCHAR(190) NOT NULL,
  customer_name    VARCHAR(120) NOT NULL,
  phone            VARCHAR(20)  NOT NULL,
  ship_address     VARCHAR(150) NOT NULL,
  ship_barangay    VARCHAR(150) NOT NULL,
  ship_city        VARCHAR(150) NOT NULL,
  ship_province    VARCHAR(150) NOT NULL,
  ship_postal_code VARCHAR(10)  NOT NULL,
  ship_notes       VARCHAR(150) NOT NULL DEFAULT '',
  payment_method   ENUM('Cash on Delivery', 'GCash') NOT NULL,
  payment_ref      VARCHAR(40)  NOT NULL DEFAULT '',
  subtotal         DECIMAL(10, 2) NOT NULL,
  delivery_fee     DECIMAL(10, 2) NOT NULL DEFAULT 0,
  total            DECIMAL(10, 2) NOT NULL,
  status           ENUM('Pending', 'Preparing', 'Out for delivery', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  -- A customer can cancel while the order is Pending, with a reason.
  cancel_reason    VARCHAR(200) NOT NULL DEFAULT '',
  cancelled_at     DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  order_id   CHAR(6) NOT NULL,
  product_id INT NOT NULL,
  name       VARCHAR(120) NOT NULL,
  price      DECIMAL(10, 2) NOT NULL,
  qty        INT NOT NULL CHECK (qty > 0),
  size       VARCHAR(5) NOT NULL DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS addresses (
  user_id     INT NOT NULL,
  id          VARCHAR(20) NOT NULL,
  position    INT NOT NULL DEFAULT 0,
  full_name   VARCHAR(150) NOT NULL,
  phone       VARCHAR(20)  NOT NULL,
  address     VARCHAR(150) NOT NULL,
  barangay    VARCHAR(150) NOT NULL,
  city        VARCHAR(150) NOT NULL,
  province    VARCHAR(150) NOT NULL,
  postal_code VARCHAR(10)  NOT NULL,
  notes       VARCHAR(150) NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  product_id   INT NOT NULL,
  user_id      INT NULL,
  name         VARCHAR(60)  NOT NULL,
  rating       TINYINT      NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      VARCHAR(600) NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS design_submissions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120)  NOT NULL,
  email       VARCHAR(190)  NOT NULL,
  title       VARCHAR(120)  NOT NULL,
  design_url  VARCHAR(500)  NOT NULL DEFAULT '',
  description VARCHAR(1000) NOT NULL,
  -- Accepted: URBN will buy and produce the design. Declined: it will not.
  status      ENUM('New', 'Reviewed', 'Accepted', 'Declined') NOT NULL DEFAULT 'New',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS newsletter_signups (
  email     VARCHAR(190) PRIMARY KEY,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
