// 社交-VIP 表情（含心动等 comment 表情），官方 social/emoji/bff/home/all
const createOption = require('../util/option.js')

module.exports = (query, request) =>
  request(`/api/social/emoji/bff/home/all`, {}, createOption(query, 'eapi'))
