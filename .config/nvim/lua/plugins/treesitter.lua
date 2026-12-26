local languages = { "go", "gomod", "gosum", "gowork" }

local function go_mappings(buf)
  local select = require("nvim-treesitter-textobjects.select")
  local move = require("nvim-treesitter-textobjects.move")

  local objects = { f = "function", a = "parameter", c = "class", i = "conditional", l = "loop" }
  for key, name in pairs(objects) do
    for prefix, part in pairs({ a = "outer", i = "inner" }) do
      local capture = "@" .. name .. "." .. part
      vim.keymap.set({ "x", "o" }, prefix .. key, function()
        select.select_textobject(capture, "textobjects")
      end, { buffer = buf, desc = "Select " .. part .. " " .. name })
    end
  end

  local function jump(key, method, capture, desc)
    vim.keymap.set({ "n", "x", "o" }, key, function()
      move[method](capture, "textobjects")
    end, { buffer = buf, desc = desc })
  end

  jump("]f", "goto_next_start", "@function.outer", "Next function start")
  jump("[f", "goto_previous_start", "@function.outer", "Previous function start")
  jump("]F", "goto_next_end", "@function.outer", "Next function end")
  jump("[F", "goto_previous_end", "@function.outer", "Previous function end")
  jump("]a", "goto_next_start", "@parameter.inner", "Next argument or parameter")
  jump("[a", "goto_previous_start", "@parameter.inner", "Previous argument or parameter")
end

return {
  {
    "nvim-treesitter/nvim-treesitter",
    branch = "main",
    lazy = false,
    enabled = vim.fn.executable("tree-sitter") == 1,
    build = ":TSUpdate",
    dependencies = {
      {
        "nvim-treesitter/nvim-treesitter-textobjects",
        branch = "main",
        lazy = false,
        opts = { select = { lookahead = true }, move = { set_jumps = true } },
      },
    },
    config = function()
      require("nvim-treesitter").install(languages)
      vim.api.nvim_create_autocmd("FileType", {
        group = vim.api.nvim_create_augroup("personal_go_treesitter", { clear = true }),
        pattern = languages,
        callback = function(event)
          -- Parser installation is asynchronous on the first launch.
          if not vim.treesitter.language.add(event.match) then
            return
          end
          vim.treesitter.start(event.buf, event.match)
          if event.match == "go" then
            go_mappings(event.buf)
          end
        end,
      })
    end,
  },
}
