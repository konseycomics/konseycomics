import { adminReading } from '../../../lib/adminReading'

export async function GET(request) {
  return adminReading(request)
}
