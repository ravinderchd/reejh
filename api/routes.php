<?php
declare(strict_types=1);

// [method, path, handler, public?]
return [
    ['GET',  '/health',                [HealthController::class, 'check'], true],

    // auth
    ['POST', '/auth/login',            [AuthController::class, 'login'], true],
    ['POST', '/auth/refresh',          [AuthController::class, 'refresh'], true],
    ['POST', '/auth/logout',           [AuthController::class, 'logout'], true],
    ['POST', '/auth/change-password',  [AuthController::class, 'changePassword']],
    ['GET',  '/me',                    [AuthController::class, 'me']],

    // app bootstrap data, search, dashboard
    ['GET',  '/meta',                  [MetaController::class, 'all']],
    ['GET',  '/search',                [SearchController::class, 'search']],
    ['GET',  '/dashboard',             [DashboardController::class, 'index']],
    // step alerts: daily email (Vercel Cron, protected by CRON_SECRET) + test email from Settings
    ['GET',  '/cron/alerts',           [AlertController::class, 'cron'], true],
    ['POST', '/alerts/test',           [AlertController::class, 'test']],

    // customers
    ['GET',    '/customers',              [CustomerController::class, 'list']],
    ['POST',   '/customers',              [CustomerController::class, 'create']],
    ['GET',    '/customers/{id}',         [CustomerController::class, 'get']],
    ['PUT',    '/customers/{id}',         [CustomerController::class, 'update']],
    ['DELETE', '/customers/{id}',         [CustomerController::class, 'delete']],
    ['POST',   '/customers/{id}/restore', [CustomerController::class, 'restore']],

    // leads
    ['GET',    '/leads',                          [LeadController::class, 'list']],
    ['POST',   '/leads',                          [LeadController::class, 'create']],
    ['GET',    '/leads/{id}',                     [LeadController::class, 'get']],
    ['PUT',    '/leads/{id}',                     [LeadController::class, 'update']],
    ['DELETE', '/leads/{id}',                     [LeadController::class, 'delete']],
    ['POST',   '/leads/{id}/restore',             [LeadController::class, 'restore']],
    ['POST',   '/leads/{id}/reuse',               [LeadController::class, 'reuse']],
    ['PUT',    '/leads/{id}/status',              [LeadController::class, 'status']],
    ['POST',   '/leads/{id}/payments',            [FinanceController::class, 'addPayment']],
    ['POST',   '/leads/{id}/close',               [FinanceController::class, 'close']],
    ['DELETE', '/payments/{id}',                  [FinanceController::class, 'deletePayment']],
    ['GET',    '/finance',                        [FinanceController::class, 'summary']],
    ['GET',    '/finance/overview',               [FinanceController::class, 'overview']],
    ['PUT',    '/leads/{id}/stages/{sid}',        [LeadController::class, 'stage']],
    ['PUT',    '/leads/{id}/checks',              [LeadController::class, 'checks']],
    ['PUT',    '/leads/{id}/assign',              [LeadController::class, 'assign']],
    ['POST',   '/leads/{id}/materials',           [LeadController::class, 'addMaterial']],
    ['POST',   '/leads/{id}/materials/{mid}/{action}', [LeadController::class, 'materialAction']],
    ['POST',   '/leads/{id}/attachments',         [AttachmentController::class, 'upload']],
    ['GET',    '/attachments/{id}',               [AttachmentController::class, 'show']],
    ['PUT',    '/attachments/{id}',               [AttachmentController::class, 'update']],
    ['DELETE', '/attachments/{id}',               [AttachmentController::class, 'delete']],

    // fabric & lace
    ['GET',    '/materials',                [MaterialController::class, 'list']],
    ['POST',   '/materials',                [MaterialController::class, 'create']],
    ['GET',    '/materials/{id}',           [MaterialController::class, 'get']],
    ['PUT',    '/materials/{id}',           [MaterialController::class, 'update']],
    ['DELETE', '/materials/{id}',           [MaterialController::class, 'delete']],
    ['POST',   '/materials/{id}/restore',   [MaterialController::class, 'restore']],
    ['POST',   '/materials/{id}/image',     [MaterialController::class, 'uploadImage']],
    ['GET',    '/materials/{id}/image',     [MaterialController::class, 'image']],
    ['DELETE', '/materials/{id}/image',     [MaterialController::class, 'deleteImage']],
    ['POST',   '/material-categories',      [MaterialController::class, 'createCategory']],
    ['PUT',    '/material-categories/{id}', [MaterialController::class, 'updateCategory']],

    // stock ledger & reports
    ['POST', '/stock/transactions',            [StockController::class, 'post']],
    ['POST', '/stock/transactions/{id}/void',  [StockController::class, 'void']],
    ['GET',  '/stock/daily',                   [StockController::class, 'daily']],
    ['GET',  '/stock/totals',                  [StockController::class, 'totals']],

    // catalogue (Owner)
    ['POST', '/categories',                [CatalogController::class, 'createCategory']],
    ['PUT',  '/categories/{id}',           [CatalogController::class, 'updateCategory']],
    ['POST', '/measurement-fields',        [CatalogController::class, 'createField']],
    ['PUT',  '/measurement-fields/{id}',   [CatalogController::class, 'updateField']],

    // public website (managed from the CRM): page data, pictures, enquiry form
    ['GET',  '/public/site',              [WebsiteController::class, 'publicSite'], true],
    ['GET',  '/public/img/{id}',          [WebsiteController::class, 'publicImg'], true],
    ['GET',  '/public/photo/{id}',        [WebsiteController::class, 'publicPhoto'], true],
    ['GET',  '/public/video/{id}',        [WebsiteController::class, 'publicVideo'], true],
    ['POST', '/public/enquiry',           [WebsiteController::class, 'enquiry'], true],
    ['GET',    '/website',                  [WebsiteController::class, 'admin']],
    ['PUT',    '/website/texts',            [WebsiteController::class, 'saveTexts']],
    ['POST',   '/website/images',           [WebsiteController::class, 'uploadImage']],
    ['DELETE', '/website/slot/{action}',    [WebsiteController::class, 'clearSlot']],
    ['GET',    '/website/candidates',       [WebsiteController::class, 'candidates']],
    ['POST',   '/website/gallery',          [WebsiteController::class, 'addGallery']],
    ['PUT',    '/website/gallery/{id}',     [WebsiteController::class, 'updateGallery']],
    ['DELETE', '/website/gallery/{id}',     [WebsiteController::class, 'deleteGallery']],
    ['GET',    '/website/categories',       [WebsiteController::class, 'categories']],
    ['POST',   '/website/categories',       [WebsiteController::class, 'addCategory']],
    ['PUT',    '/website/categories/{id}',  [WebsiteController::class, 'updateCategory']],
    ['DELETE', '/website/categories/{id}',  [WebsiteController::class, 'deleteCategory']],
    ['POST',   '/website/categories/{id}/{action}', [WebsiteController::class, 'categoryAction']],
    ['GET',    '/website/products',         [WebsiteController::class, 'products']],
    ['POST',   '/website/products',         [WebsiteController::class, 'addProduct']],
    ['POST',   '/website/products/starter', [WebsiteController::class, 'importStarter']],
    ['PUT',    '/website/products/{id}',    [WebsiteController::class, 'updateProduct']],
    ['DELETE', '/website/products/{id}',    [WebsiteController::class, 'deleteProduct']],
    ['GET',    '/website/videos',           [WebsiteController::class, 'videos']],
    ['POST',   '/website/videos',           [WebsiteController::class, 'addVideo']],
    ['POST',   '/website/videos/starter',   [WebsiteController::class, 'importStarterVideos']],
    ['PUT',    '/website/videos/{id}',      [WebsiteController::class, 'updateVideo']],
    ['DELETE', '/website/videos/{id}',      [WebsiteController::class, 'deleteVideo']],
    ['POST',   '/website/videos/{id}/{action}', [WebsiteController::class, 'videoAction']],
    ['GET',    '/website/enquiries',        [WebsiteController::class, 'enquiries']],
    ['PUT',    '/website/enquiries/{id}',   [WebsiteController::class, 'markEnquiry']],

    // admin
    ['GET',  '/users',                   [UserController::class, 'list']],
    ['POST', '/users',                   [UserController::class, 'create']],
    ['PUT',  '/users/{id}',              [UserController::class, 'update']],
    ['POST', '/users/{id}/password',     [UserController::class, 'resetPassword']],
    ['DELETE', '/users/{id}',            [UserController::class, 'delete']],
    ['GET',  '/roles',                   [UserController::class, 'roles']],
    ['PUT',  '/roles/{id}/permissions',  [UserController::class, 'setRolePermissions']],
    ['POST', '/roles',                   [UserController::class, 'createRole']],
    ['PUT',  '/roles/{id}',              [UserController::class, 'updateRole']],
    ['DELETE', '/roles/{id}',            [UserController::class, 'deleteRole']],
    ['GET',  '/settings',                [AdminController::class, 'settings']],
    ['PUT',  '/settings',                [AdminController::class, 'saveSettings']],
    ['GET',  '/audit',                   [AdminController::class, 'audit']],
    ['GET',  '/trash',                   [AdminController::class, 'trash']],
];
