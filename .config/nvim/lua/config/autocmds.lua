local group = vim.api.nvim_create_augroup("personal_config", { clear = true })

vim.api.nvim_create_autocmd("TextYankPost", {
  group = group,
  callback = function()
    vim.highlight.on_yank({ timeout = 150 })
  end,
})

vim.api.nvim_create_autocmd({ "FocusGained", "TermClose", "TermLeave" }, {
  group = group,
  command = "checktime",
})

local function format_go(buf)
  local client = vim.lsp.get_clients({ bufnr = buf, name = "gopls" })[1]
  if not client or not client.initialized then
    return
  end

  -- Both requests must finish before :write takes the buffer contents.
  local timeout = 3000
  local params = vim.lsp.util.make_range_params(0, client.offset_encoding)
  params.context = { only = { "source.organizeImports" }, diagnostics = {} }
  local response, err = client:request_sync("textDocument/codeAction", params, timeout, buf)
  if not response or response.err then
    vim.notify("gopls import cleanup failed: " .. (response and response.err.message or err or "no response"), vim.log.levels.WARN)
    return
  end

  for _, action in ipairs(response.result or {}) do
    if action.edit then
      vim.lsp.util.apply_workspace_edit(action.edit, client.offset_encoding)
    end
  end
  vim.lsp.buf.format({ bufnr = buf, id = client.id, async = false, timeout_ms = timeout })
end

-- Preserve the old save-time cleanup without disturbing the cursor or search history.
vim.api.nvim_create_autocmd("BufWritePre", {
  group = group,
  callback = function(args)
    if vim.bo[args.buf].buftype ~= "" or not vim.bo[args.buf].modifiable then
      return
    end

    local view = vim.fn.winsaveview()
    vim.cmd([[keeppatterns silent! %s/ \+$//e]])
    vim.fn.winrestview(view)
    if vim.bo[args.buf].filetype == "go" then
      format_go(args.buf)
    end
  end,
})

vim.api.nvim_create_autocmd("FileType", {
  group = group,
  pattern = { "javascript", "javascriptreact", "ruby", "typescript", "typescriptreact", "yaml" },
  callback = function()
    vim.opt_local.shiftwidth = 2
    vim.opt_local.softtabstop = 2
    vim.opt_local.tabstop = 2
  end,
})

vim.api.nvim_create_autocmd("FileType", {
  group = group,
  pattern = { "gitcommit", "html", "markdown", "text" },
  callback = function()
    vim.opt_local.spell = true
  end,
})

-- Filetype plugins can replace formatoptions, so apply these preferences afterward.
vim.api.nvim_create_autocmd("FileType", {
  group = group,
  callback = function()
    vim.opt_local.formatoptions:append({ "j", "n" })
  end,
})

